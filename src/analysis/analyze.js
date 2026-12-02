import { Chess } from 'chess.js'
import { explainMove } from './explain.js'

export const CLASSES = {
  best: { color: '#5fb04a', label: 'Eng yaxshi', sym: '★' },
  excellent: { color: '#7fb85a', label: "A'lo", sym: '!' },
  good: { color: '#9bb36b', label: 'Yaxshi', sym: '✓' },
  inaccuracy: { color: '#e6b422', label: 'Noaniqlik', sym: '?!' },
  mistake: { color: '#e8822a', label: 'Xato', sym: '?' },
  blunder: { color: '#d63c3c', label: "Qo'pol xato", sym: '??' },
  forced: { color: '#8a8a8a', label: 'Majburiy', sym: '□' },
}
export const CLASS_ORDER = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder', 'forced']
export const BAD_CLASSES = ['inaccuracy', 'mistake', 'blunder']

// ---------- PGN ----------

export function parseGame(pgn) {
  const chess = new Chess()
  chess.loadPgn(pgn)
  const history = chess.history({ verbose: true })
  const startFen = history.length ? history[0].before : chess.fen()
  const fens = [startFen, ...history.map((m) => m.after)]
  const moves = history.map((m, i) => ({
    ply: i + 1,
    // Yurish raqami FEN'dagi fullmove maydonidan olinadi
    moveNo: parseInt(m.before.split(' ')[5], 10) || 1,
    color: m.color,
    san: m.san,
    uci: m.from + m.to + (m.promotion || ''),
    from: m.from,
    to: m.to,
    fenBefore: m.before,
    fenAfter: m.after,
  }))
  return { startFen, fens, moves }
}

// ---------- Baholash ----------

// {cp} | {mate} (musbat — oq mat qiladi) | {winner:'w'|'b'}
export function terminalEval(fen) {
  const c = new Chess(fen)
  if (c.isCheckmate()) return { winner: c.turn() === 'w' ? 'b' : 'w' }
  if (c.isStalemate() || c.isInsufficientMaterial()) return { cp: 0, draw: true }
  return null
}

export function toWhiteEval(score, fen) {
  const sign = fen.split(' ')[1] === 'w' ? 1 : -1
  if (score.type === 'mate') {
    if (score.value === 0) return { winner: sign === 1 ? 'b' : 'w' }
    return { mate: score.value * sign }
  }
  return { cp: score.value * sign }
}

export function winPct(ev) {
  if (!ev) return 50
  if (ev.winner) return ev.winner === 'w' ? 100 : 0
  if (ev.mate != null) return ev.mate > 0 ? 100 : 0
  const cp = Math.max(-1000, Math.min(1000, ev.cp))
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)
}

export function moverWin(ev, color) {
  const w = winPct(ev)
  return color === 'w' ? w : 100 - w
}

export function evalText(ev) {
  if (!ev) return '…'
  if (ev.winner) return ev.winner === 'w' ? '1-0' : '0-1'
  if (ev.mate != null) return (ev.mate > 0 ? '+' : '-') + 'M' + Math.abs(ev.mate)
  const v = ev.cp / 100
  return (v > 0 ? '+' : '') + v.toFixed(2)
}

// Rang uchun mat bormi (o'sha rang mat qiladi)
export function hasMateFor(ev, color) {
  if (!ev) return false
  if (ev.winner) return ev.winner === color
  if (ev.mate != null) return color === 'w' ? ev.mate > 0 : ev.mate < 0
  return false
}

export function accuracyFromDrop(drop) {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669))
}

export function uciLineToSan(fen, ucis, max = 99) {
  const c = new Chess(fen)
  const out = []
  for (const u of ucis.slice(0, max)) {
    try {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' })
      out.push(m.san)
    } catch {
      break
    }
  }
  return out
}

export function classify({ legalCount, played, best, drop, before, after, color }) {
  if (legalCount === 1) return 'forced'
  if (best && played === best) return 'best'
  let cls
  if (drop < 2) cls = 'excellent'
  else if (drop < 5) cls = 'good'
  else if (drop < 10) cls = 'inaccuracy'
  else if (drop < 20) cls = 'mistake'
  else cls = 'blunder'
  const opp = color === 'w' ? 'b' : 'w'
  if (hasMateFor(after, opp) && !hasMateFor(before, opp)) cls = 'blunder'
  if (hasMateFor(before, color) && !hasMateFor(after, color)) {
    if (CLASS_ORDER.indexOf(cls) < CLASS_ORDER.indexOf('mistake')) cls = 'mistake'
  }
  return cls
}

// ---------- To'liq tahlil ----------

export async function analyzeGame(pgn, { engine, depth = 14, onProgress, isCancelled } = {}) {
  const { fens, moves } = parseGame(pgn)
  const results = new Array(fens.length) // {ev, bestmove, pv}
  for (let i = 0; i < fens.length; i++) {
    if (isCancelled && isCancelled()) throw new Error('cancelled')
    const fen = fens[i]
    const term = terminalEval(fen)
    if (term) {
      results[i] = { ev: term, bestmove: null, pv: [] }
    } else {
      const r = await engine.analyze(fen, { depth })
      results[i] = { ev: toWhiteEval(r.score, fen), bestmove: r.bestmove, pv: r.pv }
    }
    onProgress && onProgress(i + 1, fens.length, results[i].ev, i)
  }
  return buildAnalysis(fens, moves, results)
}

export function buildAnalysis(fens, moves, results) {
  const out = moves.map((mv, i) => {
    const before = results[i].ev
    const after = results[i + 1].ev
    const wBefore = moverWin(before, mv.color)
    const wAfter = moverWin(after, mv.color)
    const drop = Math.max(0, wBefore - wAfter)
    const legalCount = new Chess(mv.fenBefore).moves().length
    const bestUci = results[i].bestmove
    const bestPv = results[i].pv || []
    const refutePv = results[i + 1].pv || []
    const bestPvSan = uciLineToSan(mv.fenBefore, bestPv)
    const refutePvSan = uciLineToSan(mv.fenAfter, refutePv)
    const cls = classify({ legalCount, played: mv.uci, best: bestUci, drop, before, after, color: mv.color })
    const m = {
      ...mv,
      evalBefore: before,
      evalAfter: after,
      bestUci,
      bestSan: bestUci ? uciLineToSan(mv.fenBefore, [bestUci])[0] || null : null,
      bestPv,
      bestPvSan,
      refutePv,
      refutePvSan,
      drop,
      accuracy: accuracyFromDrop(drop),
      cls,
    }
    m.explain = explainMove(m)
    return m
  })
  return { fens, evals: results.map((r) => r.ev), moves: out, summary: summarize(out) }
}

export function summarize(moves) {
  const s = {}
  for (const c of ['w', 'b']) {
    const mine = moves.filter((m) => m.color === c)
    const counts = Object.fromEntries(CLASS_ORDER.map((k) => [k, 0]))
    for (const m of mine) counts[m.cls]++
    s[c] = {
      accuracy: mine.length ? mine.reduce((a, m) => a + m.accuracy, 0) / mine.length : null,
      counts,
      moves: mine.length,
    }
  }
  return s
}
