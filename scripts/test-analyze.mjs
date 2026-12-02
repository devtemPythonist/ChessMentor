// Node testi: bitta o'yinni tahlil qilib, har bir yurish klassi va izohini chiqaradi.
// Ishlatish:
//   node scripts/test-analyze.mjs                       -> ichki namunaviy o'yin
//   node scripts/test-analyze.mjs games.json [index] [depth]
//   node scripts/test-analyze.mjs game.pgn [index] [depth]
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { Engine } from '../src/engine/engine.js'
import { analyzeGame, CLASSES, evalText } from '../src/analysis/analyze.js'
import { gamesFromFileText } from '../src/services/chesscom.js'

const require = createRequire(import.meta.url)

const SAMPLE = `[Event "Namuna"]
[White "Oq"]
[Black "Qora"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`

function nodeTransport() {
  let handler = () => {}
  const sf = require('stockfish')('lite-single', (line) => handler(line))
  return {
    send: (cmd) => sf.processCommand(cmd),
    onLine: (fn) => (handler = fn),
    terminate: () => sf.terminate && sf.terminate(),
  }
}

const [file, idxArg, depthArg] = process.argv.slice(2)
const depth = parseInt(depthArg || '12', 10)
let game
if (file) {
  const { games } = gamesFromFileText(readFileSync(file, 'utf8'))
  game = games[parseInt(idxArg || '0', 10)]
  if (!game) throw new Error("Bunday indeksli o'yin yo'q")
} else {
  game = { pgn: SAMPLE, white: { name: 'Oq' }, black: { name: 'Qora' } }
}

console.log(`${game.white.name} — ${game.black.name}, chuqurlik ${depth}`)
const engine = new Engine(nodeTransport())
const t0 = Date.now()
const res = await analyzeGame(game.pgn, { engine, depth })
for (const m of res.moves) {
  const num = m.color === 'w' ? `${m.moveNo}.` : `${m.moveNo}...`
  console.log(
    `${num.padEnd(6)} ${m.san.padEnd(8)} ${CLASSES[m.cls].sym.padEnd(3)} ${m.cls.padEnd(11)} ${evalText(m.evalAfter).padStart(7)}  ${m.explain.title}`
  )
  for (const l of m.explain.lines) console.log('         · ' + l)
  if (m.explain.tip) console.log('         💡 ' + m.explain.tip)
}
const s = res.summary
console.log(`\nAniqlik: Oq ${s.w.accuracy?.toFixed(1)}%, Qora ${s.b.accuracy?.toFixed(1)}%`)
console.log(`Vaqt: ${((Date.now() - t0) / 1000).toFixed(1)} s`)
engine.terminate()
process.exit(0)
