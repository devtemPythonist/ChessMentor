// "Keyingi yurish maslahati": pozitsiyani tekshirish va eng yaxshi yurishni o'zbekcha tushuntirish
import { Chess } from 'chess.js'
import { PIECE_NAME, PIECE_ACC, playLine, materialDiff } from './explain.js'
import { toWhiteEval, uciLineToSan, winPct } from './analyze.js'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

const POSS_ACC = { p: 'piyodasini', n: 'otini', b: 'filini', r: 'ruhini', q: 'farzinini', k: 'shohini' }
const CAP = (s) => s.charAt(0).toUpperCase() + s.slice(1)

// ---------- FEN yordamchilari ----------

export function boardPart(fen) {
  return fen.split(' ')[0]
}
export function turnOf(fen) {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w'
}
function expand(placement) {
  return placement
    .replace(/\d/g, (d) => '.'.repeat(+d))
    .split('/')
}
function pieceAt(rows, sq) {
  const f = sq.charCodeAt(0) - 97
  const r = 8 - parseInt(sq[1], 10)
  return rows[r] ? rows[r][f] : undefined
}

// Erkin joylashtirilgan pozitsiyadan to'liq FEN (rokirovka huquqlari taxmin qilinadi)
export function buildFen(placement, turn) {
  const rows = expand(placement)
  let c = ''
  if (pieceAt(rows, 'e1') === 'K') {
    if (pieceAt(rows, 'h1') === 'R') c += 'K'
    if (pieceAt(rows, 'a1') === 'R') c += 'Q'
  }
  if (pieceAt(rows, 'e8') === 'k') {
    if (pieceAt(rows, 'h8') === 'r') c += 'k'
    if (pieceAt(rows, 'a8') === 'r') c += 'q'
  }
  return `${placement} ${turn} ${c || '-'} - 0 1`
}

export function withTurn(fen, turn) {
  const parts = fen.split(' ')
  parts[1] = turn
  parts[3] = '-' // navbat almashganda an passan bekor
  return parts.join(' ')
}

// Pozitsiya dvigatelga berishga yaroqlimi? (Stockfish noto'g'ri pozitsiyada ishdan chiqishi mumkin)
export function validatePosition(fen) {
  const placement = boardPart(fen)
  const flat = expand(placement).join('')
  const count = (ch) => flat.split(ch).length - 1
  if (count('K') !== 1) return count('K') === 0 ? "Oq shoh yo'q — taxtaga oq shohni qo'ying." : 'Oq shoh bittadan ortiq.'
  if (count('k') !== 1) return count('k') === 0 ? "Qora shoh yo'q — taxtaga qora shohni qo'ying." : 'Qora shoh bittadan ortiq.'
  const rows = expand(placement)
  if (/[pP]/.test(rows[0]) || /[pP]/.test(rows[7])) return "Piyoda 1- yoki 8-qatorda turishi mumkin emas."
  if (count('P') > 8 || count('p') > 8) return "Piyodalar soni 8 tadan ko'p."
  let chess
  try {
    chess = new Chess(fen)
  } catch (e) {
    return "Pozitsiya noto'g'ri: " + (e && e.message ? e.message : '')
  }
  // Navbati bo'lmagan tomon shax ostida bo'lmasligi kerak
  try {
    const other = new Chess(withTurn(fen, turnOf(fen) === 'w' ? 'b' : 'w'))
    if (other.isCheck()) {
      return turnOf(fen) === 'w'
        ? "Qora shoh shax ostida, lekin navbat oqda — bunday pozitsiya bo'lmaydi. Navbatni Qoraga o'tkazing."
        : "Oq shoh shax ostida, lekin navbat qorada — bunday pozitsiya bo'lmaydi. Navbatni Oqqa o'tkazing."
    }
  } catch {
    /* e'tiborsiz */
  }
  if (chess.isCheckmate()) return { over: true, text: `Mat! ${turnOf(fen) === 'w' ? 'Qoralar' : 'Oqlar'} yutdi.` }
  if (chess.isStalemate()) return { over: true, text: "Pat — yurish yo'q, durang." }
  if (chess.isInsufficientMaterial()) return { over: true, text: 'Mat qilish uchun material yetarli emas — durang.' }
  return null
}

// ---------- Baho matni ----------

export function evalWords(ev) {
  if (!ev) return ''
  if (ev.winner) return ev.winner === 'w' ? 'Oqlar yutdi' : 'Qoralar yutdi'
  if (ev.mate != null) return `${ev.mate > 0 ? 'Oqlar' : 'Qoralar'} ${Math.abs(ev.mate)} yurishda mat qiladi`
  const a = Math.abs(ev.cp)
  const side = ev.cp > 0 ? 'Oqlar' : 'Qoralar'
  if (a < 35) return 'Pozitsiya taxminan teng'
  if (a < 100) return `${side} biroz yaxshiroq`
  if (a < 250) return `${side} ustun`
  return `${side} katta ustunlikka ega`
}

// ---------- Yurishni so'z bilan tasvirlash ----------

export function describeMove(fen, uci) {
  const c = new Chess(fen)
  let m
  try {
    m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' })
  } catch {
    return null
  }
  const piece = CAP(PIECE_NAME[m.piece])
  let text
  if (m.san.startsWith('O-O-O')) text = 'Uzun rokirovka: shoh c-katakka, ruh d-katakka o\'tadi.'
  else if (m.san.startsWith('O-O')) text = 'Qisqa rokirovka: shoh g-katakka, ruh f-katakka o\'tadi.'
  else if (m.captured) text = `${piece} ${m.from} dan ${m.to} ga yurib, ${PIECE_ACC[m.captured]} oladi.`
  else text = `${piece} ${m.from} dan ${m.to} ga yuradi.`
  if (m.promotion) text += ` Piyoda ${PIECE_NAME[m.promotion]}ga aylanadi.`
  if (c.isCheckmate()) text += ' Bu — mat!'
  else if (c.isCheck()) text += ' Shax beriladi.'
  return { san: m.san, piece: m.piece, from: m.from, to: m.to, captured: m.captured, text, fenAfter: c.fen(), castle: m.san.startsWith('O-O'), check: c.isCheck(), mate: c.isCheckmate() }
}

// ---------- Asosiy maslahat ----------

const CENTER = ['d4', 'e4', 'd5', 'e5']

// lines: engine.analyzeMulti natijasi; threat: raqib navbati bo'lganda topilgan chiziq (ixtiyoriy)
export function buildAdvice(fen, lines, threat) {
  const turn = turnOf(fen)
  const opp = turn === 'w' ? 'b' : 'w'
  const fullmove = parseInt(fen.split(' ')[5], 10) || 1
  const options = lines
    .filter((l) => l.pv && l.pv.length)
    .map((l) => {
      const ev = toWhiteEval(l.score, fen)
      const d = describeMove(fen, l.pv[0])
      return {
        uci: l.pv[0],
        san: d ? d.san : l.pv[0],
        desc: d,
        ev,
        win: turn === 'w' ? winPct(ev) : 100 - winPct(ev),
        pv: l.pv,
        pvSan: uciLineToSan(fen, l.pv.slice(0, 10)),
      }
    })
  if (!options.length) return null
  const best = options[0]
  const reasons = []
  let tip = null

  // Raqib tahdidi (agar navbat unda bo'lganida nima qilardi)
  let threatInfo = null
  if (threat && threat.pv && threat.pv.length) {
    const tFen = withTurn(fen, opp)
    const tEv = toWhiteEval(threat.score, tFen)
    const tLine = playLine(tFen, threat.pv, 4, 2)
    const before = materialDiff(new Chess(tFen), opp)
    const tGain = materialDiff(tLine.chess, opp) - before
    const tMove = describeMove(tFen, threat.pv[0])
    const oppMates = tEv.mate != null && (opp === 'w' ? tEv.mate > 0 : tEv.mate < 0)
    if (tMove && (oppMates || tGain >= 2)) {
      const cap = tLine.captures.filter((x) => x.by === opp).sort((a, b) => b.value - a.value)[0]
      threatInfo = {
        san: tMove.san,
        uci: threat.pv[0],
        text: oppMates
          ? `Raqib ${tMove.san} bilan ${Math.abs(tEv.mate)} yurishda mat qilishga tahdid qilyapti!`
          : `Raqib ${tMove.san} bilan ${cap ? PIECE_ACC[cap.piece] : 'material'} olishga tahdid qilyapti (taxminan ${tGain} ochko).`,
      }
    }
  }

  const myMate = best.ev.mate != null && (turn === 'w' ? best.ev.mate > 0 : best.ev.mate < 0)
  const theyMate = best.ev.mate != null && !myMate
  const line = playLine(fen, best.pv, 6, 2)
  const gain = materialDiff(line.chess, turn) - materialDiff(new Chess(fen), turn)
  const myCap = line.captures.filter((x) => x.by === turn).sort((a, b) => b.value - a.value)[0]
  const d = best.desc

  if (d && d.mate) {
    reasons.push('Bu yurish darhol mat qiladi — o\'yin tugaydi! 🎉')
    tip = "Maslahat: har doim avval shaxlarni ko'rib chiqing — mat ko'pincha shaxdan boshlanadi."
  } else if (myMate) {
    reasons.push(`Sizda ${Math.abs(best.ev.mate)} yurishda majburiy mat bor: ${best.pvSan.slice(0, Math.abs(best.ev.mate) * 2 - 1).join(' ')}.`)
    tip = "Maslahat: majburiy yurishlarni (shax, urish, tahdid) birinchi navbatda hisoblang."
  } else if (theyMate) {
    reasons.push(
      `Pozitsiya juda og'ir: raqib ${Math.abs(best.ev.mate)} yurishda mat qila oladi. Bu yurish qarshilikni eng uzoq davom ettiradi.`
    )
    tip = 'Maslahat: shohingiz atrofidagi bo\'sh kataklar va ochiq chiziqlarga e\'tibor bering.'
  } else if (new Chess(fen).isCheck() && !(gain >= 2 && myCap)) {
    reasons.push(
      d && d.piece === 'k'
        ? 'Shohingiz shax ostida — shoh xavfsiz katakka qochadi.'
        : 'Shohingiz shax ostida — bu yurish shaxdan eng yaxshi himoya.'
    )
    tip = "Maslahat: shaxdan uch xil qutulish mumkin — qochish, to'sish yoki shax berayotgan donani urish. Uchalasini ham tekshiring."
  } else if (threatInfo && best.uci !== threatInfo.uci) {
    reasons.push(threatInfo.text + ' Bu yurish shu tahdidga javob beradi.')
    tip = "Maslahat: yurishdan oldin doim so'rang — «raqib keyingi yurishda nima qilmoqchi?»"
  } else if (gain >= 2 && myCap) {
    reasons.push(`Bu chiziqda raqibning ${POSS_ACC[myCap.piece]} yutasiz — taxminan +${gain} ochko material.`)
    tip = "Maslahat: raqibning himoyasiz donalarini qidiring — «nimani ura olaman?» deb so'rang."
  } else if (d && d.castle) {
    reasons.push('Shohni xavfsiz joyga olib qo\'yadi va ruhni o\'yinga qo\'shadi.')
    tip = 'Maslahat: ochilishda tezroq rokirovka qiling va donalarni rivojlantiring.'
  } else if (d && ['n', 'b'].includes(d.piece) && fullmove <= 12 && /[18]/.test(d.from[1])) {
    reasons.push('Yengil donani rivojlantiradi va markazni nazorat qilishga yordam beradi.')
    tip = 'Maslahat: ochilishda har bir donani bir marta yurib, tezroq o\'yinga kiriting.'
  } else if (d && d.piece === 'p' && CENTER.includes(d.to)) {
    reasons.push('Markazni egallaydi — markaz nazorati donalaringizga ko\'proq joy beradi.')
    tip = 'Maslahat: markazdagi piyodalar donalaringiz uchun mustahkam tayanch bo\'ladi.'
  } else if (d && d.check) {
    reasons.push('Shax beradi va raqibni javob berishga majbur qiladi — tashabbus sizda qoladi.')
  } else {
    reasons.push('Pozitsiyani yaxshilaydi: donalaringiz faolroq bo\'ladi va raqibga qarshi o\'yin kuchayadi.')
    tip = '2–3 nomzod yurishni solishtiring va har birida raqibning eng yaxshi javobini o\'ylang.'
  }

  // Muqobil yurishlar bilan solishtirish
  const alts = options.slice(1).map((o) => ({ ...o, diff: Math.max(0, best.win - o.win) }))
  if (alts.length && alts[0].diff < 3) reasons.push(`${alts[0].san} ham deyarli shunchalik kuchli.`)

  return {
    turn,
    best,
    alts,
    reasons,
    tip,
    threat: threatInfo,
    evalText: evalWords(best.ev),
    gain,
  }
}
