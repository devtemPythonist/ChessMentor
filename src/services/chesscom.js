// Chesscom Published-Data API (kalit kerak emas) + fayl/PGN zaxira manbalari
import { Chess } from 'chess.js'

const API = 'https://api.chess.com/pub/player'

export const MONTHS_UZ = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr',
]

export class ChessComError extends Error {}

async function getJson(url) {
  let res
  try {
    res = await fetch(url)
  } catch {
    throw new ChessComError(
      "Tarmoq xatosi: Chesscom bilan bog'lanib bo'lmadi. Internetni tekshiring yoki fayldan yuklang."
    )
  }
  if (res.status === 404) throw new ChessComError('Bunday foydalanuvchi topilmadi. Nikni tekshiring.')
  if (res.status === 429) throw new ChessComError("Juda ko'p so'rov yuborildi. Bir daqiqadan so'ng qayta urinib ko'ring.")
  if (!res.ok) throw new ChessComError(`Chesscom xatosi (${res.status}). Keyinroq urinib ko'ring.`)
  try {
    return await res.json()
  } catch {
    throw new ChessComError("Chesscom javobini o'qib bo'lmadi.")
  }
}

export async function fetchArchives(username) {
  const u = encodeURIComponent(username.trim().toLowerCase())
  const data = await getJson(`${API}/${u}/games/archives`)
  return [...(data.archives || [])].reverse()
}

// Profil va reytinglar (ixtiyoriy: xato bo'lsa null qaytaradi)
export async function fetchProfile(username) {
  const u = encodeURIComponent(username.trim().toLowerCase())
  try {
    const [profile, stats] = await Promise.all([
      getJson(`${API}/${u}`).catch(() => null),
      getJson(`${API}/${u}/stats`).catch(() => null),
    ])
    if (!profile && !stats) return null
    const rating = (k) => {
      const x = stats && stats[k]
      if (!x || !x.last) return null
      return {
        rating: x.last.rating,
        best: x.best ? x.best.rating : null,
        win: x.record ? x.record.win : 0,
        loss: x.record ? x.record.loss : 0,
        draw: x.record ? x.record.draw : 0,
      }
    }
    return {
      username: profile?.username || username,
      name: profile?.name || null,
      avatar: profile?.avatar || null,
      title: profile?.title || null,
      url: profile?.url || `https://www.chess.com/member/${u}`,
      country: profile?.country ? profile.country.split('/').pop() : null,
      joined: profile?.joined ? profile.joined * 1000 : null,
      followers: profile?.followers ?? null,
      ratings: {
        rapid: rating('chess_rapid'),
        blitz: rating('chess_blitz'),
        bullet: rating('chess_bullet'),
        daily: rating('chess_daily'),
      },
      puzzles: stats?.tactics?.highest?.rating ?? null,
    }
  } catch {
    return null
  }
}

export function archiveParts(url) {
  const m = url.match(/(\d{4})\/(\d{2})$/)
  if (!m) return { month: url, year: '' }
  return { month: MONTHS_UZ[parseInt(m[2], 10) - 1], year: m[1] }
}

export function archiveLabel(url) {
  const m = url.match(/(\d{4})\/(\d{2})$/)
  if (!m) return url
  return `${MONTHS_UZ[parseInt(m[2], 10) - 1]} ${m[1]}`
}

export async function fetchMonth(archiveUrl, username) {
  const data = await getJson(archiveUrl)
  return normalizeGames(data.games || [], username)
}

function openingFromEco(eco) {
  if (!eco || typeof eco !== 'string') return null
  const seg = eco.split('/').filter(Boolean).pop()
  return seg ? decodeURIComponent(seg).replace(/-/g, ' ') : null
}

const DRAW_RESULTS = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']

export function normalizeChessComGame(g, username) {
  const me = (username || '').toLowerCase()
  const w = g.white || {}
  const b = g.black || {}
  let myColor = null
  if (me && (w.username || '').toLowerCase() === me) myColor = 'w'
  else if (me && (b.username || '').toLowerCase() === me) myColor = 'b'
  let outcome = null
  if (myColor) {
    const r = (myColor === 'w' ? w : b).result
    if (r === 'win') outcome = 'win'
    else if (DRAW_RESULTS.includes(r)) outcome = 'draw'
    else if (r) outcome = 'loss'
  }
  return {
    id: g.uuid || g.url || hash(g.pgn || ''),
    url: g.url || null,
    pgn: g.pgn,
    white: { name: w.username || '?', rating: w.rating ?? null },
    black: { name: b.username || '?', rating: b.rating ?? null },
    myColor,
    outcome,
    endTime: g.end_time ? g.end_time * 1000 : null,
    timeClass: g.time_class || null,
    opening: openingFromEco(g.eco),
  }
}

export function normalizeGames(games, username) {
  return games
    .filter((g) => (g.rules || 'chess') === 'chess' && g.pgn)
    .map((g) => normalizeChessComGame(g, username))
    .sort((a, b) => (b.endTime || 0) - (a.endTime || 0))
}

function hash(s) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return 'g' + (h >>> 0).toString(36)
}

// ---------- Fayl / PGN ----------

export function mostFrequentPlayer(games) {
  const cnt = {}
  for (const g of games) {
    for (const side of ['white', 'black']) {
      const n = g[side]?.username
      if (n) cnt[n.toLowerCase()] = (cnt[n.toLowerCase()] || 0) + 1
    }
  }
  let best = null
  for (const [n, c] of Object.entries(cnt)) if (!best || c > cnt[best]) best = n
  return best
}

export function splitPgn(text) {
  const norm = text.replace(/\r\n?/g, '\n').trim()
  if (!norm) return []
  const parts = norm.split(/\n\s*\n(?=\[Event )/)
  return parts.map((p) => p.trim()).filter(Boolean)
}

function tag(pgn, name) {
  const m = pgn.match(new RegExp(`\\[${name}\\s+"([^"]*)"\\]`))
  return m ? m[1] : null
}

export function gameFromPgn(pgn, username) {
  const c = new Chess()
  c.loadPgn(pgn) // xato bo'lsa — istisno
  const white = tag(pgn, 'White') || 'Oq'
  const black = tag(pgn, 'Black') || 'Qora'
  const result = tag(pgn, 'Result')
  const me = (username || '').toLowerCase()
  let myColor = null
  if (me && white.toLowerCase() === me) myColor = 'w'
  else if (me && black.toLowerCase() === me) myColor = 'b'
  let outcome = null
  if (myColor && result && result !== '*') {
    if (result === '1/2-1/2') outcome = 'draw'
    else if ((result === '1-0') === (myColor === 'w')) outcome = 'win'
    else outcome = 'loss'
  }
  const date = tag(pgn, 'UTCDate') || tag(pgn, 'Date')
  const time = tag(pgn, 'UTCTime') || tag(pgn, 'EndTime')
  let endTime = null
  if (date && /^\d{4}\.\d{2}\.\d{2}$/.test(date)) {
    const iso = date.replace(/\./g, '-') + 'T' + (time && /^\d{2}:\d{2}/.test(time) ? time.slice(0, 8) : '00:00:00') + 'Z'
    const t = Date.parse(iso)
    if (!Number.isNaN(t)) endTime = t
  }
  const num = (s) => (s && /^\d+$/.test(s) ? parseInt(s, 10) : null)
  return {
    id: tag(pgn, 'Link') || hash(pgn),
    url: tag(pgn, 'Link'),
    pgn,
    white: { name: white, rating: num(tag(pgn, 'WhiteElo')) },
    black: { name: black, rating: num(tag(pgn, 'BlackElo')) },
    myColor,
    outcome,
    endTime,
    timeClass: null,
    opening: openingFromEco(tag(pgn, 'ECOUrl')) || tag(pgn, 'Opening'),
  }
}

export function gamesFromPgnText(text, username) {
  const out = []
  for (const p of splitPgn(text)) {
    try {
      out.push(gameFromPgn(p, username))
    } catch {
      /* noto'g'ri PGN o'tkazib yuboriladi */
    }
  }
  if (!out.length) throw new ChessComError("PGN o'qib bo'lmadi. Matnni tekshiring.")
  return out
}

// Fayl: Chesscom JSON ({games:[...]}) yoki .pgn
export function gamesFromFileText(text, username) {
  const trimmed = text.trim()
  // PGN ham "[" bilan boshlanadi ([Event "..."]), shuning uchun JSON massivini alohida tekshiramiz
  if (trimmed.startsWith('{') || /^\[\s*[{\]]/.test(trimmed)) {
    let data
    try {
      data = JSON.parse(trimmed)
    } catch {
      throw new ChessComError("JSON faylni o'qib bo'lmadi.")
    }
    const games = Array.isArray(data) ? data : data.games || []
    if (!games.length) throw new ChessComError("Faylda o'yinlar topilmadi.")
    const user = username || mostFrequentPlayer(games)
    return { games: normalizeGames(games, user), username: user }
  }
  return { games: gamesFromPgnText(text, username), username }
}

// ---------- localStorage ----------

export function load(key, def) {
  try {
    const v = localStorage.getItem('cm.' + key)
    return v == null ? def : JSON.parse(v)
  } catch {
    return def
  }
}
export function save(key, val) {
  try {
    localStorage.setItem('cm.' + key, JSON.stringify(val))
  } catch {
    /* e'tiborsiz */
  }
}
