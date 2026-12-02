// Mashqlar xaritasi uchun topishmoqlar to'plamini yaratadi -> src/data/puzzles.json
//
// Manba: Lichess topishmoqlar bazasi (CC0) dan 30 000 talik tasodifiy qism,
// GitHub: redsteadz/PuzzledChess (assets/lichess_db_puzzle.csv).
//
// Ishlatish:
//   node scripts/build-puzzles.mjs                 -> CSV'ni GitHub'dan yuklab oladi
//   node scripts/build-puzzles.mjs mening.csv      -> mahalliy CSV (Lichess formati)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'

const SOURCE_URL = 'https://raw.githubusercontent.com/redsteadz/PuzzledChess/main/assets/lichess_db_puzzle.csv'
const PER_LEVEL = 6
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// Olamlar va darajalar (mavzu = Lichess "Themes" teglaridan biri, 'mix' = aralash)
const WORLDS = [
  {
    id: 'w1',
    name: "Boshlang'ich",
    range: [400, 950],
    levels: ['mateIn1', 'mateIn1', 'hangingPiece', 'backRankMate', 'mateIn1', 'fork', 'promotion', 'mateIn2', 'kingsideAttack', 'mix'],
  },
  {
    id: 'w2',
    name: 'Taktika',
    range: [850, 1300],
    levels: ['fork', 'pin', 'skewer', 'mateIn2', 'discoveredAttack', 'hangingPiece', 'deflection', 'smotheredMate', 'sacrifice', 'attraction', 'endgame', 'mix'],
  },
  {
    id: 'w3',
    name: "O'rta daraja",
    range: [1250, 1650],
    levels: ['fork', 'pin', 'discoveredAttack', 'mateIn2', 'deflection', 'attraction', 'trappedPiece', 'intermezzo', 'sacrifice', 'mateIn3', 'defensiveMove', 'mix'],
  },
  {
    id: 'w4',
    name: 'Kuchli',
    range: [1600, 2050],
    levels: ['sacrifice', 'quietMove', 'clearance', 'pin', 'fork', 'defensiveMove', 'mateIn3', 'advancedPawn', 'zugzwang', 'exposedKing', 'mix'],
  },
  {
    id: 'w5',
    name: 'Usta',
    range: [2000, 2600],
    levels: ['sacrifice', 'quietMove', 'defensiveMove', 'discoveredAttack', 'attraction', 'zugzwang', 'clearance', 'advancedPawn', 'mix', 'mix'],
  },
]

function parseCsvLine(line) {
  const out = []
  let cur = ''
  let q = false
  for (const ch of line) {
    if (ch === '"') q = !q
    else if (ch === ',' && !q) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out
}

async function loadCsv() {
  const file = process.argv[2]
  if (file) return readFileSync(file, 'utf8')
  console.log('CSV yuklanmoqda:', SOURCE_URL)
  const res = await fetch(SOURCE_URL)
  if (!res.ok) throw new Error('Yuklab bo\'lmadi: ' + res.status)
  return res.text()
}

// Topishmoq to'g'riligini tekshirish: barcha yurishlar qonuniy bo'lishi kerak
function valid(p) {
  try {
    const c = new Chess(p.fen)
    for (const u of p.moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
    return true
  } catch {
    return false
  }
}

const text = await loadCsv()
const all = []
for (const line of text.split(/\r?\n/)) {
  if (!line || line.startsWith('PuzzleId')) continue
  const f = parseCsvLine(line)
  if (f.length < 8) continue
  const p = {
    id: f[0],
    fen: f[1],
    moves: f[2].split(' '),
    rating: +f[3],
    rd: +f[4],
    pop: +f[5],
    plays: +f[6],
    themes: f[7].split(' '),
  }
  // Sifat filtri: mashhur, ko'p o'ynalgan, reytingi barqaror
  if (p.pop < 80 || p.plays < 100 || p.rd > 100) continue
  if (p.moves.length < 2 || p.moves.length > 8) continue
  all.push(p)
}
console.log('Sifatli topishmoqlar:', all.length)

const used = new Set()
const worlds = []
for (const w of WORLDS) {
  const [lo, hi] = w.range
  const levels = []
  w.levels.forEach((theme, i) => {
    // Daraja ichida qiyinlik o'sib boradi
    const target = lo + ((hi - lo) * (i + 0.5)) / w.levels.length
    const pool = all
      .filter((p) => !used.has(p.id) && p.rating >= lo - 50 && p.rating <= hi + 50)
      .filter((p) => (theme === 'mix' ? true : p.themes.includes(theme)))
      .sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target) || b.pop - a.pop)
    const picked = []
    for (const p of pool) {
      if (picked.length >= PER_LEVEL) break
      if (!valid(p)) continue
      picked.push(p)
      used.add(p.id)
    }
    if (picked.length < PER_LEVEL) {
      console.warn(`! ${w.name} / ${theme}: faqat ${picked.length} ta topildi`)
      if (!picked.length) return
    }
    picked.sort((a, b) => a.rating - b.rating)
    levels.push({
      id: `${w.id}-${levels.length + 1}`,
      theme,
      puzzles: picked.map((p) => ({ id: p.id, fen: p.fen, moves: p.moves.join(' '), rating: p.rating, themes: p.themes.join(' ') })),
    })
  })
  worlds.push({ id: w.id, name: w.name, range: w.range, levels })
}

const out = {
  source: 'Lichess puzzle database (CC0), 30k subset from github.com/redsteadz/PuzzledChess',
  generated: new Date().toISOString().slice(0, 10),
  worlds,
}
const dest = join(root, 'src', 'data', 'puzzles.json')
mkdirSync(dirname(dest), { recursive: true })
writeFileSync(dest, JSON.stringify(out))
const n = worlds.reduce((a, w) => a + w.levels.reduce((b, l) => b + l.puzzles.length, 0), 0)
console.log(`Tayyor: ${worlds.length} olam, ${worlds.reduce((a, w) => a + w.levels.length, 0)} daraja, ${n} topishmoq -> ${dest}`)
