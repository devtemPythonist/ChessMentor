// Qoidaga asoslangan o'zbekcha izohlar (AI ishlatilmaydi)
import { Chess } from 'chess.js'

export const PIECE_NAME = { p: 'piyoda', n: 'ot', b: 'fil', r: 'ruh', q: 'farzin', k: 'shoh' }
export const PIECE_ACC = { p: 'piyodani', n: 'otni', b: 'filni', r: 'ruhni', q: 'farzinni', k: 'shohni' }
export const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export const TITLES = {
  best: 'Eng yaxshi yurish!',
  excellent: "A'lo yurish.",
  good: 'Yaxshi yurish.',
  inaccuracy: 'Noaniqlik — bundan yaxshiroq yurish bor edi.',
  mistake: 'Xato!',
  blunder: "Qo'pol xato!",
  forced: 'Majburiy yurish.',
  mate: 'Mat! 🎉',
}

export const TIPS = {
  allowMate:
    "Maslahat: har bir yurishdan oldin raqibning barcha shaxlarini tekshiring — «shohim xavfsizmi? Qaysi katak himoyasiz?»",
  missedMate:
    "Maslahat: har yurishda avval majburiy yurishlarni ko'rib chiqing: shaxlar, urishlar va tahdidlar. Mat ko'pincha shaxdan boshlanadi.",
  loss: "Maslahat: har bir yurishdan oldin o'zingizdan so'rang — «raqib endi nimani ura oladi? Donam himoyalanganmi?»",
  gain: "Maslahat: raqib yurishidan keyin doim so'rang — «u qaysi donasini himoyasiz qoldirdi? Men nimani ura olaman?»",
  positional:
    "Maslahat: donalaringizni faollashtiring, markazni nazorat qiling va shoh xavfsizligini unutmang. Yurishdan oldin 2–3 nomzod yurishni solishtiring.",
}

function hasMateFor(ev, color) {
  if (!ev) return false
  if (ev.winner) return ev.winner === color
  if (ev.mate != null) return color === 'w' ? ev.mate > 0 : ev.mate < 0
  return false
}

export function materialDiff(chess, color) {
  let d = 0
  for (const row of chess.board())
    for (const sq of row) if (sq) d += (sq.color === color ? 1 : -1) * PIECE_VALUE[sq.type]
  return d
}

// Dvigatel chizig'ini o'ynaydi: 6 yarim yurishgacha, keyin faqat urishlar davom etsa yana 2 tagacha
export function playLine(fen, ucis, maxPlies = 6, extra = 2) {
  const c = new Chess(fen)
  const captures = []
  for (let i = 0; i < ucis.length && i < maxPlies + extra; i++) {
    const u = ucis[i]
    let m
    try {
      m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' })
    } catch {
      break
    }
    if (i >= maxPlies && !m.captured) {
      c.undo()
      break
    }
    if (m.captured) captures.push({ san: m.san, piece: m.captured, by: m.color, value: PIECE_VALUE[m.captured] })
  }
  return { chess: c, captures }
}

function topCapture(captures, by) {
  let best = null
  for (const cap of captures) if (cap.by === by && (!best || cap.value > best.value)) best = cap
  return best
}

export function materialCheck(m) {
  const me = m.color
  const opp = me === 'w' ? 'b' : 'w'
  const before = materialDiff(new Chess(m.fenBefore), me)
  // O'ynalgan yurish + raqibning eng yaxshi javobi
  const played = playLine(m.fenBefore, [m.uci, ...(m.refutePv || [])], 7, 2)
  const loss = before - materialDiff(played.chess, me)
  const lossCap = topCapture(played.captures, opp)
  // Eng yaxshi chiziq
  const bestLine = playLine(m.fenBefore, m.bestPv || [], 6, 2)
  const gain = materialDiff(bestLine.chess, me) - before
  const gainCap = topCapture(bestLine.captures, me)
  return { loss, lossCap, gain, gainCap }
}

function mateIn(ev) {
  return ev && ev.mate != null ? Math.abs(ev.mate) : null
}

const join = (arr) => (arr && arr.length ? arr.join(' ') : '—')

export function explainMove(m) {
  const lines = []
  let tip = null
  let reason = null
  const afterChess = new Chess(m.fenAfter)
  if (afterChess.isCheckmate()) {
    return { title: TITLES.mate, lines: ["Raqib shohi mat bo'ldi. O'yin tugadi!"], tip: null, reason: 'mate' }
  }
  const title = TITLES[m.cls]
  const opp = m.color === 'w' ? 'b' : 'w'

  if (m.cls === 'forced') {
    lines.push("Bu pozitsiyada boshqa qonuniy yurish yo'q edi.")
  } else if (['inaccuracy', 'mistake', 'blunder'].includes(m.cls)) {
    const allowsMate = hasMateFor(m.evalAfter, opp) && !hasMateFor(m.evalBefore, opp)
    const missedMate = hasMateFor(m.evalBefore, m.color) && !hasMateFor(m.evalAfter, m.color)
    const mat = materialCheck(m)
    if (allowsMate) {
      reason = 'allowMate'
      const n = mateIn(m.evalAfter) || 1
      lines.push(`Bu yurishdan keyin raqibda ${n} yurishda mat bor: ${join(m.refutePvSan)}.`)
    } else if (missedMate) {
      reason = 'missedMate'
      const n = mateIn(m.evalBefore) || 1
      lines.push(`Sizda ${n} yurishda mat bor edi: ${join(m.bestPvSan)}.`)
    } else if (mat.loss >= 2 && mat.lossCap) {
      reason = 'loss'
      lines.push(
        `Bu yurishdan keyin raqib ${mat.lossCap.san} o'ynab, ${PIECE_ACC[mat.lossCap.piece]} oladi. Natijada taxminan ${mat.loss} ochko material yo'qotasiz.`
      )
    } else if (mat.gain >= 2 && mat.gainCap && m.bestSan) {
      reason = 'gain'
      lines.push(
        `${m.bestSan} bilan raqibning ${PIECE_ACC[mat.gainCap.piece]} olish mumkin edi (taxminan +${mat.gain} ochko).`
      )
    } else {
      reason = 'positional'
      lines.push(`Bu yurish pozitsiyangizni yomonlashtirdi: g'alaba ehtimoli ${Math.round(m.drop)}% ga kamaydi.`)
    }
    if (m.bestSan) lines.push(`Eng yaxshi yurish: ${m.bestSan}. Davomi: ${join((m.bestPvSan || []).slice(0, 6))}`)
    if (m.refutePvSan && m.refutePvSan.length)
      lines.push(`Raqibning eng yaxshi javobi: ${join(m.refutePvSan.slice(0, 4))}`)
    tip = TIPS[reason]
  } else if (m.cls === 'best') {
    lines.push('Dvigatel ham aynan shu yurishni tanlagan bo\'lardi.')
  } else {
    if (m.bestSan && m.bestSan !== m.san) lines.push(`Dvigatel tanlovi: ${m.bestSan}. Farq juda kichik.`)
  }
  return { title, lines, tip, reason }
}
