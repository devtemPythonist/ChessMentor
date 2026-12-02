<script>
import { reactive } from 'vue'
import { START_FEN } from '../analysis/advise.js'
// "Keyingi yurish maslahati" holati — bo'limlar orasida o'tganda saqlanib qoladi
const state = reactive({
  fen: START_FEN,
  mode: 'legal', // 'legal' — qoida bo'yicha, 'free' — erkin joylashtirish
  undo: [], // oldingi holatlar (orqaga qaytarish uchun)
  startFen: START_FEN, // yurishlar chizig'i boshlanadigan pozitsiya
  moves: [], // [{ san, fen, from, to }]
  cursor: 0, // nechta yurish qo'llangan (0..moves.length)
  pasteText: '',
  orientation: 'w',
  tool: null, // 'P','N',... 'p','n',... yoki 'x' (o'chirgich)
  lastMove: null,
})
</script>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { Chess } from 'chess.js'
import Icon from '../components/Icon.vue'
import BoardView from '../components/BoardView.vue'
import EvalBar from '../components/EvalBar.vue'
import { useEngine } from '../engine/useEngine.js'
import { store } from '../services/store.js'
import { evalText } from '../analysis/analyze.js'
import { gameFromPgn } from '../services/chesscom.js'
import {
  START_FEN,
  buildFen,
  withTurn,
  turnOf,
  boardPart,
  validatePosition,
  buildAdvice,
} from '../analysis/advise.js'

const emit = defineEmits(['open', 'go'])
const engine = useEngine()

const PIECES_W = ['K', 'Q', 'R', 'B', 'N', 'P']
const PIECES_B = ['k', 'q', 'r', 'b', 'n', 'p']
const GLYPH = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙', k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
const EMPTY_FEN = '8/8/8/8/8/8/8/8 w - - 0 1'

const turn = computed(() => turnOf(state.fen))
const problem = computed(() => validatePosition(state.fen))
const blocking = computed(() => (typeof problem.value === 'string' ? problem.value : null))
const gameOver = computed(() => (problem.value && typeof problem.value === 'object' ? problem.value.text : null))

// ---------- Taxtadagi o'zgarishlar ----------
function snapshot() {
  state.undo.push({
    fen: state.fen,
    startFen: state.startFen,
    moves: state.moves.slice(),
    cursor: state.cursor,
    lastMove: state.lastMove,
  })
  if (state.undo.length > 200) state.undo.shift()
}
// Yurishlar chizig'idan tashqaridagi o'zgarish (erkin joylash, navbat, FEN): chiziq shu yerdan qayta boshlanadi
function setPosition(newFen, lastMove = null) {
  snapshot()
  state.fen = newFen
  state.startFen = newFen
  state.moves = []
  state.cursor = 0
  state.lastMove = lastMove
}
// Qoida bo'yicha yurish: chiziqqa qo'shiladi (o'rtadan yurilsa, keyingilari kesiladi)
function addMove(san, fen, from, to) {
  snapshot()
  state.moves = state.moves.slice(0, state.cursor)
  state.moves.push({ san, fen, from, to })
  state.cursor = state.moves.length
  state.fen = fen
  state.lastMove = { from, to }
}
function goTo(n) {
  n = Math.max(0, Math.min(state.moves.length, n))
  state.cursor = n
  if (n === 0) {
    state.fen = state.startFen
    state.lastMove = null
  } else {
    const m = state.moves[n - 1]
    state.fen = m.fen
    state.lastMove = { from: m.from, to: m.to }
  }
}

function placementRows() {
  return boardPart(state.fen)
    .replace(/\d/g, (d) => '.'.repeat(+d))
    .split('/')
    .map((r) => r.split(''))
}
function rowsToPlacement(rows) {
  return rows.map((r) => r.join('').replace(/\.+/g, (m) => m.length)).join('/')
}

function onMove(mv) {
  if (state.mode === 'free' || mv.free) {
    const rows = placementRows()
    const at = (sq) => [8 - parseInt(sq[1], 10), sq.charCodeAt(0) - 97]
    const [fr, fc] = at(mv.from)
    const [tr, tc] = at(mv.to)
    const piece = rows[fr][fc]
    if (piece === '.') return
    rows[tr][tc] = piece
    rows[fr][fc] = '.'
    setPosition(buildFen(rowsToPlacement(rows), turn.value), { from: mv.from, to: mv.to })
    return
  }
  try {
    const c = new Chess(state.fen)
    const m = c.move({ from: mv.from, to: mv.to, promotion: mv.promotion || 'q' })
    addMove(m.san, c.fen(), m.from, m.to)
  } catch {
    /* noqonuniy yurish */
  }
}

function onSquare(sq) {
  if (!state.tool) return
  const rows = placementRows()
  const r = 8 - parseInt(sq[1], 10)
  const c = sq.charCodeAt(0) - 97
  const val = state.tool === 'x' ? '.' : state.tool
  if (rows[r][c] === val) return
  // Shoh bitta bo'lishi kerak: eskisini olib tashlaymiz
  if (val === 'K' || val === 'k') for (const row of rows) for (let i = 0; i < 8; i++) if (row[i] === val) row[i] = '.'
  rows[r][c] = val
  setPosition(buildFen(rowsToPlacement(rows), turn.value))
}

function setTurn(t) {
  if (t === turn.value) return
  setPosition(withTurn(state.fen, t))
}
function setMode(m) {
  if (m === state.mode) return
  state.mode = m
  if (m === 'legal') {
    state.tool = null
    // Erkin rejimda hech narsa joylanmagan bo'lsa — oldingi pozitsiyaga qaytamiz
    if (isEmpty.value && beforeFree) {
      snapshot()
      Object.assign(state, beforeFree)
    }
    beforeFree = null
    return
  }
  // Erkin joylash: taxta bo'shatiladi, foydalanuvchi donalarni o'zi qo'yadi (avval shoh)
  beforeFree = {
    fen: state.fen,
    startFen: state.startFen,
    moves: state.moves.slice(),
    cursor: state.cursor,
    lastMove: state.lastMove,
  }
  setPosition(withTurn(EMPTY_FEN, turn.value))
  state.tool = 'K'
}
let beforeFree = null
function undo() {
  const prev = state.undo.pop()
  if (!prev) return
  Object.assign(state, prev)
}
function resetStart() {
  setPosition(START_FEN)
}
function clearBoard() {
  if (state.mode !== 'free' && !isEmpty.value)
    beforeFree = { fen: state.fen, startFen: state.startFen, moves: state.moves.slice(), cursor: state.cursor, lastMove: state.lastMove }
  setPosition(withTurn(EMPTY_FEN, turn.value))
  state.mode = 'free'
  state.tool = 'K'
}
const isEmpty = computed(() => /^(8\/){7}8$/.test(boardPart(state.fen)))
function flip() {
  state.orientation = state.orientation === 'w' ? 'b' : 'w'
}

// ---------- Yurishlarni joylash ----------
const lineEl = ref(null)
watch(
  () => state.cursor,
  async () => {
    await new Promise((r) => setTimeout(r, 0))
    lineEl.value?.querySelector('.lmv.cur')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
)
const pasteError = ref('')
const pasteInfo = ref('')
const FEN_RE = /^([pnbrqkPNBRQK1-8]+\/){7}[pnbrqkPNBRQK1-8]+(\s+[wb])?/

function cleanMoves(text) {
  return text
    .replace(/\[[^\]]*\]/g, ' ') // PGN sarlavhalari
    .replace(/\{[^}]*\}/g, ' ') // izohlar
    .replace(/;[^\n]*/g, ' ')
    .replace(/\$\d+/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ') // yurish raqamlari: 1. 1... 12.
    .replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/g, ' ')
    .replace(/[!?]+/g, '')
    .replace(/0-0-0/g, 'O-O-O')
    .replace(/0-0/g, 'O-O')
    .split(/\s+/)
    .filter(Boolean)
}
function stripVariations(text) {
  let out = ''
  let depth = 0
  for (const ch of text) {
    if (ch === '(') depth++
    else if (ch === ')') depth = Math.max(0, depth - 1)
    else if (!depth) out += ch
  }
  return out
}

function applyPaste() {
  pasteError.value = ''
  pasteInfo.value = ''
  const text = state.pasteText.trim()
  if (!text) return
  // Faqat FEN joylangan bo'lsa
  if (FEN_RE.test(text) && !/\d+\.\s*[a-hKQRBNO]/.test(text)) {
    fenInput.value = text
    applyFen()
    return
  }
  const fenTag = text.match(/\[FEN\s+"([^"]+)"\]/)
  const start = fenTag ? fenTag[1] : START_FEN
  let c
  try {
    c = new Chess(start)
  } catch {
    pasteError.value = "[FEN] sarlavhasidagi pozitsiya noto'g'ri."
    return
  }
  const tokens = cleanMoves(stripVariations(text))
  const moves = []
  let bad = null
  for (const tok of tokens) {
    let m
    try {
      m = c.move(tok, { strict: false })
    } catch {
      m = null
    }
    if (!m) {
      bad = tok
      break
    }
    moves.push({ san: m.san, fen: c.fen(), from: m.from, to: m.to })
  }
  if (!moves.length) {
    pasteError.value = bad
      ? `«${bad}» yurishini tushunib bo'lmadi. Masalan: 1. e4 e5 2. Nf3 Nc6`
      : "Yurishlar topilmadi. Masalan: 1. e4 e5 2. Nf3 Nc6"
    return
  }
  snapshot()
  state.mode = 'legal'
  state.tool = null
  state.startFen = start
  state.moves = moves
  goTo(moves.length)
  if (bad) {
    const no = Math.floor(moves.length / 2) + 1
    pasteError.value = `${moves.length} ta yarim yurish qo'yildi. «${bad}» (${no}-yurish) qoidaga to'g'ri kelmadi — shu joyda to'xtadik.`
  } else {
    pasteInfo.value = `${moves.length} ta yarim yurish qo'yildi.`
  }
}
async function pasteClipboard() {
  try {
    state.pasteText = await navigator.clipboard.readText()
    applyPaste()
  } catch {
    pasteError.value = "Buferdan o'qib bo'lmadi — matnni qo'lda joylang."
  }
}

// Joylangan yurishlarni to'liq o'yin sifatida tahlil qilish (GameView)
function analyzeLine() {
  if (!state.moves.length) return
  const c = new Chess(state.startFen)
  for (const m of state.moves) c.move(m.san)
  if (state.startFen !== START_FEN) {
    c.setHeader('SetUp', '1')
    c.setHeader('FEN', state.startFen)
  }
  try {
    emit('open', gameFromPgn(c.pgn(), store.settings.username.trim() || null))
  } catch {
    /* e'tiborsiz */
  }
}

// Yurishlar ro'yxati (raqamlar bilan)
const lineItems = computed(() => {
  const startTurn = turnOf(state.startFen)
  let no = parseInt(state.startFen.split(' ')[5], 10) || 1
  let side = startTurn
  return state.moves.map((m, i) => {
    const label = side === 'w' ? `${no}. ${m.san}` : i === 0 ? `${no}... ${m.san}` : m.san
    const item = { label, side, i }
    if (side === 'b') no++
    side = side === 'w' ? 'b' : 'w'
    return item
  })
})

// FEN maydoni
const fenInput = ref('')
const fenError = ref('')
watch(
  () => state.fen,
  (f) => (fenInput.value = f),
  { immediate: true }
)
function applyFen() {
  const f = fenInput.value.trim()
  if (!f) return
  try {
    const parts = f.split(/\s+/)
    if (parts.length < 2) parts.push('w')
    while (parts.length < 6) parts.push(parts.length === 2 ? '-' : parts.length === 3 ? '-' : parts.length === 4 ? '0' : '1')
    const full = parts.slice(0, 6).join(' ')
    if (!/^([pnbrqkPNBRQK1-8]+\/){7}[pnbrqkPNBRQK1-8]+$/.test(parts[0])) throw new Error()
    setPosition(full)
    fenError.value = ''
  } catch {
    fenError.value = "FEN noto'g'ri. Masalan: " + START_FEN
  }
}
async function copyFen() {
  try {
    await navigator.clipboard.writeText(state.fen)
    copied.value = true
    setTimeout(() => (copied.value = false), 1200)
  } catch {
    /* e'tiborsiz */
  }
}
const copied = ref(false)

// ---------- Maslahat (Stockfish) ----------
const advice = ref(null)
const thinking = ref(false)
const selected = ref(0)
let token = 0
let timer = null

async function think() {
  const my = ++token
  const fen = state.fen
  if (blocking.value || gameOver.value) {
    advice.value = null
    thinking.value = false
    return
  }
  thinking.value = true
  try {
    const depth = Math.min(store.settings.depth, 16)
    const lines = await engine.analyzeMulti(fen, { depth, multipv: 3 })
    if (my !== token) return
    let threat = null
    const inCheck = new Chess(fen).isCheck()
    if (!inCheck) {
      const tFen = withTurn(fen, turnOf(fen) === 'w' ? 'b' : 'w')
      if (!validatePosition(tFen)) {
        const t = await engine.analyze(tFen, { depth: Math.min(depth, 10) })
        if (my !== token) return
        threat = t
      }
    }
    advice.value = buildAdvice(fen, lines, threat)
    selected.value = 0
  } catch (e) {
    if (my === token) advice.value = null
  } finally {
    if (my === token) thinking.value = false
  }
}
watch(
  () => state.fen,
  () => {
    clearTimeout(timer)
    timer = setTimeout(think, 350)
  }
)
onMounted(think)
onBeforeUnmount(() => {
  clearTimeout(timer)
  token++
})

const allOptions = computed(() => (advice.value ? [advice.value.best, ...advice.value.alts] : []))
const arrows = computed(() => {
  if (!advice.value || state.tool) return []
  const types = ['success', 'info', 'secondary']
  const out = allOptions.value
    .map((o, i) => ({ from: o.uci.slice(0, 2), to: o.uci.slice(2, 4), type: types[i] || 'secondary', i }))
    .filter((a) => a.i === selected.value || a.i === 0 || selected.value === -1)
  if (advice.value.threat) {
    const u = advice.value.threat.uci
    out.push({ from: u.slice(0, 2), to: u.slice(2, 4), type: 'danger' })
  }
  return out.reverse()
})
const curOption = computed(() => allOptions.value[selected.value] || allOptions.value[0])

function playOption(o) {
  try {
    const c = new Chess(state.fen)
    const m = c.move({ from: o.uci.slice(0, 2), to: o.uci.slice(2, 4), promotion: o.uci[4] || 'q' })
    if (state.mode === 'free') state.mode = 'legal'
    addMove(m.san, c.fen(), m.from, m.to)
  } catch {
    /* e'tiborsiz */
  }
}

const movable = computed(() => {
  if (state.tool) return null
  if (state.mode === 'free') return 'both'
  if (blocking.value || gameOver.value) return null
  return turn.value
})
const sideName = (t) => (t === 'w' ? 'Oq' : 'Qora')
const pvPairs = computed(() => {
  const o = curOption.value
  if (!o) return []
  const fm = parseInt(state.fen.split(' ')[5], 10) || 1
  let no = fm
  let side = turn.value
  return o.pvSan.slice(0, 8).map((san, i) => {
    const mover = side
    const label = mover === 'w' ? `${no}. ${san}` : i === 0 ? `${no}... ${san}` : san
    if (mover === 'b') no++
    side = mover === 'w' ? 'b' : 'w'
    return { label, san, side: mover }
  })
})
</script>

<template>
  <div class="view">
    <div class="page-head fade-up">
      <span class="ph-ic" style="background: linear-gradient(135deg, #4cc6ff, #1b8fd1)"><Icon name="bulb" /></span>
      <div>
        <h1>Keyingi yurish maslahati</h1>
        <p class="muted">Yurishlarni joylang yoki doskada o'ynang, kim yurishini belgilang — eng yaxshi keyingi yurishni izoh bilan ko'rsatamiz.</p>
      </div>
    </div>

    <div class="cols">
      <!-- Chap: taxta -->
      <div class="left fade-up" style="animation-delay: 0.05s">
        <!-- Kim yuradi -->
        <div class="turn-toggle" :class="turn">
          <span class="tt-pill"></span>
          <button :class="{ on: turn === 'w' }" @click="setTurn('w')">
            <span class="sw w"></span> Oq yuradi
          </button>
          <button :class="{ on: turn === 'b' }" @click="setTurn('b')">
            <span class="sw b"></span> Qora yuradi
          </button>
        </div>

        <div class="board-row">
          <EvalBar :ev="advice ? advice.best.ev : null" :orientation="state.orientation" />
          <div class="board-box">
            <BoardView
              :fen="state.fen"
              :orientation="state.orientation"
              :last-move="state.lastMove"
              :arrows="arrows"
              :movable="movable"
              :free="state.mode === 'free'"
              :placing="!!state.tool"
              @move="onMove"
              @square="onSquare"
            />
          </div>
        </div>

        <div class="toolbar">
          <div class="mode">
            <span class="m-pill" :style="{ transform: state.mode === 'free' ? 'translateX(100%)' : 'none' }"></span>
            <button :class="{ on: state.mode === 'legal' }" @click="setMode('legal')">♟ Qoida<span class="lg"> bo'yicha</span></button>
            <button :class="{ on: state.mode === 'free' }" @click="setMode('free')">✋ Erkin<span class="lg"> joylash</span></button>
          </div>
          <div class="acts">
            <button title="Orqaga qaytarish" :disabled="!state.undo.length" @click="undo"><Icon name="undo" :size="18" /></button>
            <button title="Boshlang'ich pozitsiya" @click="resetStart"><Icon name="reset" :size="18" /></button>
            <button title="Taxtani tozalash" @click="clearBoard"><Icon name="trash" :size="18" /></button>
            <button title="Taxtani aylantirish" @click="flip"><Icon name="flip" :size="18" /></button>
          </div>
        </div>

        <Transition name="fade">
          <section v-if="state.moves.length" class="line-card card">
            <div class="lc-head">
              <span class="muted small">Yurishlar · {{ state.cursor }}/{{ state.moves.length }}</span>
              <div class="lc-nav">
                <button title="Boshiga" :disabled="state.cursor === 0" @click="goTo(0)">⏮</button>
                <button title="Oldingi" :disabled="state.cursor === 0" @click="goTo(state.cursor - 1)">◀</button>
                <button title="Keyingi" :disabled="state.cursor === state.moves.length" @click="goTo(state.cursor + 1)">▶</button>
                <button title="Oxiriga" :disabled="state.cursor === state.moves.length" @click="goTo(state.moves.length)">⏭</button>
              </div>
            </div>
            <div ref="lineEl" class="lchips">
              <button class="lmv start" :class="{ cur: state.cursor === 0 }" @click="goTo(0)">Boshi</button>
              <button
                v-for="it in lineItems"
                :key="it.i"
                class="lmv"
                :class="[it.side, { cur: state.cursor === it.i + 1, after: it.i + 1 > state.cursor }]"
                @click="goTo(it.i + 1)"
              >
                {{ it.label }}
              </button>
            </div>
            <button class="full" @click="analyzeLine"><Icon name="review" :size="16" /> Butun o'yinni tahlil qilish</button>
          </section>
        </Transition>

        <Transition name="fade">
          <div v-if="state.mode === 'free'" class="palette card">
            <p class="muted small">
              Donani tanlang va katakni bosing. Taxtadagi donalarni istalgan joyga sudrashingiz mumkin.
            </p>
            <div class="prow">
              <button
                v-for="p in PIECES_W"
                :key="p"
                class="pc white"
                :class="{ on: state.tool === p }"
                @click="state.tool = state.tool === p ? null : p"
              >
                {{ GLYPH[p] }}
              </button>
            </div>
            <div class="prow">
              <button
                v-for="p in PIECES_B"
                :key="p"
                class="pc black"
                :class="{ on: state.tool === p }"
                @click="state.tool = state.tool === p ? null : p"
              >
                {{ GLYPH[p] }}
              </button>
            </div>
            <div class="prow">
              <button class="tool" :class="{ on: state.tool === 'x' }" @click="state.tool = state.tool === 'x' ? null : 'x'">
                <Icon name="eraser" :size="18" /> O'chirgich
              </button>
              <button class="tool" :class="{ on: !state.tool }" @click="state.tool = null">✋ Surish</button>
            </div>
          </div>
        </Transition>

        <div class="fen card">
          <input v-model="fenInput" spellcheck="false" aria-label="FEN" @keydown.enter="applyFen" />
          <button @click="applyFen">Qo'llash</button>
          <button @click="copyFen">{{ copied ? '✓' : 'Nusxa' }}</button>
        </div>
        <p v-if="fenError" class="error">{{ fenError }}</p>
      </div>

      <!-- O'ng: maslahat -->
      <div class="right">
        <section class="card paste fade-up" style="animation-delay: 0.08s">
          <div class="ps-head">
            <Icon name="clipboard" :size="18" />
            <b>Yurishlarni joylash</b>
            <button class="ghost sm" type="button" @click="pasteClipboard">Buferdan</button>
          </div>
          <textarea
            v-model="state.pasteText"
            rows="2"
            spellcheck="false"
            placeholder="1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 ...  (yoki FEN)"
            @keydown.enter.ctrl.prevent="applyPaste"
            @keydown.enter.meta.prevent="applyPaste"
          ></textarea>
          <button class="primary" type="button" :disabled="!state.pasteText.trim()" @click="applyPaste">
            <Icon name="play" :size="16" /> Doskaga qo'yish
          </button>
          <p v-if="pasteError" class="perr">{{ pasteError }}</p>
          <p v-else-if="pasteInfo" class="pok">✓ {{ pasteInfo }}</p>
        </section>

        <section class="card advice fade-up" style="animation-delay: 0.1s">
          <div class="adv-head">
            <span class="who" :class="turn"><span class="sw" :class="turn"></span>{{ sideName(turn) }} yuradi</span>
            <span v-if="thinking" class="thinking"><span class="knight">♞</span> o'ylayapti…</span>
            <span v-else-if="advice" class="ev">{{ evalText(advice.best.ev) }}</span>
          </div>

          <div v-if="isEmpty" class="warn over">
            <span>✋</span>
            <div>
              <b>Taxta bo'sh — donalarni o'zingiz joylang</b>
              <p>Pastdagi donalardan birini tanlang va katakni bosing. Avval ikkala shohni qo'ying, keyin kim yurishini belgilang.</p>
            </div>
          </div>
          <div v-else-if="blocking" class="warn">
            <span>⚠️</span>
            <div>
              <b>Pozitsiyani tahlil qilib bo'lmaydi</b>
              <p>{{ blocking }}</p>
            </div>
          </div>
          <div v-else-if="gameOver" class="warn over">
            <span>🏁</span>
            <div>
              <b>O'yin tugagan</b>
              <p>{{ gameOver }}</p>
            </div>
          </div>

          <template v-else-if="advice">
            <div class="adv-body" :class="{ stale: thinking }">
              <Transition name="swap" mode="out-in">
                <div :key="state.fen + selected" class="bestbox">
                  <span class="label">{{ selected === 0 ? 'Eng yaxshi yurish' : `${selected + 1}-variant` }}</span>
                  <div class="bm">
                    <span class="bm-san" :class="'s' + selected">{{ curOption.san }}</span>
                    <span class="bm-ev">{{ evalText(curOption.ev) }}</span>
                  </div>
                  <p v-if="curOption.desc" class="bm-desc">{{ curOption.desc.text }}</p>
                </div>
              </Transition>

              <ul v-if="selected === 0" class="reasons">
                <li v-for="(r, i) in advice.reasons" :key="i" :style="{ animationDelay: 0.1 + i * 0.07 + 's' }">
                  <span>{{ i === 0 ? '💬' : '➕' }}</span>{{ r }}
                </li>
              </ul>
              <p class="evalw muted">📊 {{ advice.evalText }}</p>

              <div class="line">
                <span class="muted small">Davomi:</span>
                <span v-for="(p, i) in pvPairs" :key="i" class="lchip" :class="p.side" :style="{ animationDelay: i * 0.04 + 's' }">{{ p.label }}</span>
              </div>

              <p v-if="advice.threat && selected === 0 && !advice.reasons[0].startsWith(advice.threat.text)" class="threat">
                <span>⚠️</span>{{ advice.threat.text }}
              </p>
              <p v-if="advice.tip && selected === 0" class="tip"><span>💡</span>{{ advice.tip.replace(/^Maslahat:\s*/, '') }}</p>

              <button class="primary play" @click="playOption(curOption)">
                <Icon name="play" :size="16" /> {{ curOption.san }} ni taxtada o'ynash
              </button>
            </div>

            <div v-if="allOptions.length > 1" class="opts">
              <span class="muted small">Variantlar</span>
              <button
                v-for="(o, i) in allOptions"
                :key="o.uci"
                class="opt"
                :class="{ on: selected === i }"
                @click="selected = i"
              >
                <span class="dot" :class="'c' + i"></span>
                <b>{{ o.san }}</b>
                <span class="muted">{{ evalText(o.ev) }}</span>
                <span v-if="i === 0" class="tag best">eng yaxshi</span>
                <span v-else-if="o.diff < 3" class="tag eq">deyarli teng</span>
                <span v-else class="tag worse">−{{ o.diff.toFixed(0) }}%</span>
              </button>
            </div>
            <div class="legend muted small">
              <span><i class="c0"></i>eng yaxshi</span>
              <span><i class="c1"></i>2-variant</span>
              <span v-if="advice.threat"><i class="cr"></i>raqib tahdidi</span>
            </div>
          </template>

          <div v-else class="skel-lines"><span></span><span></span><span></span></div>
        </section>

      </div>
    </div>

  </div>
</template>

<style scoped>
.cols {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
@media (min-width: 900px) {
  .cols {
    flex-direction: row;
    align-items: flex-start;
  }
  .left {
    flex: 0 0 min(540px, 48vw);
    position: sticky;
    top: 24px;
  }
  .right {
    flex: 1;
    min-width: 0;
  }
}
.left,
.right {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.small {
  font-size: 12px;
}

/* Kim yuradi */
.turn-toggle {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  padding: 4px;
  border-radius: 16px;
  background: var(--card-glass);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
  margin-left: 32px;
}
.tt-pill {
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  width: calc(50% - 4px);
  border-radius: 12px;
  background: linear-gradient(135deg, #ffffff, #e3ecf5);
  box-shadow: 0 6px 16px -6px rgba(0, 0, 0, 0.3);
  transition: transform 0.45s var(--spring), background 0.3s;
}
.turn-toggle.b .tt-pill {
  transform: translateX(100%);
  background: linear-gradient(135deg, #3a4654, #151c24);
}
.turn-toggle button {
  position: relative;
  z-index: 1;
  background: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px;
  font-weight: 700;
  color: var(--muted);
}
.turn-toggle button:hover:not(:disabled) {
  background: none;
  transform: none;
}
.turn-toggle.w button.on {
  color: #1c2733;
}
.turn-toggle.b button.on {
  color: #fff;
}
.sw {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  display: inline-block;
  border: 1px solid rgba(0, 0, 0, 0.25);
}
.sw.w {
  background: #fff;
}
.sw.b {
  background: #1d232a;
  border-color: rgba(255, 255, 255, 0.3);
}

.board-row {
  display: flex;
  gap: 6px;
  align-items: stretch;
}
.board-box {
  flex: 1;
  min-width: 0;
}

.toolbar {
  display: flex;
  gap: 8px;
  margin-left: 32px;
  flex-wrap: wrap;
}
.mode {
  position: relative;
  flex: 1;
  min-width: 220px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  padding: 4px;
  border-radius: 14px;
  background: var(--card-glass);
  border: 1px solid var(--border);
}
.m-pill {
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  width: calc(50% - 4px);
  border-radius: 10px;
  background: var(--grad);
  box-shadow: var(--glow);
  transition: transform 0.45s var(--spring);
}
.mode button {
  position: relative;
  z-index: 1;
  background: none;
  font-size: 13px;
  padding: 8px 4px;
  color: var(--muted);
}
.mode button:hover:not(:disabled) {
  background: none;
  transform: none;
}
.mode button.on {
  color: #fff;
  font-weight: 700;
}
.acts {
  display: flex;
  gap: 4px;
  padding: 4px;
  border-radius: 14px;
  background: var(--card-glass);
  border: 1px solid var(--border);
}
.acts button {
  width: 38px;
  padding: 8px 0;
  display: grid;
  place-items: center;
  background: transparent;
}
.acts button:hover:not(:disabled) {
  background: var(--accent-soft);
  color: var(--accent);
}

.palette {
  margin-left: 32px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
}
.palette p {
  margin: 0;
}
.prow {
  display: flex;
  gap: 6px;
}
.pc {
  flex: 1;
  height: 44px;
  padding: 0;
  font-size: 28px;
  line-height: 1;
  border-radius: 12px;
  display: grid;
  place-items: center;
}
.pc.white {
  background: #eef3f8;
  color: #1c2733;
}
.pc.black {
  background: #8fb5d6;
  color: #111;
}
.pc.on,
.tool.on {
  box-shadow: 0 0 0 3px var(--accent), var(--glow);
  transform: translateY(-2px);
}
.tool {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
}
.tool.on {
  background: var(--accent-soft);
  color: var(--accent);
}

.fen {
  margin-left: 32px;
  display: flex;
  gap: 6px;
  padding: 6px;
}
.fen input {
  flex: 1;
  min-width: 0;
  font-family: ui-monospace, monospace;
  font-size: 12px;
  padding: 8px 10px;
}
.fen button {
  font-size: 13px;
  padding: 8px 10px;
}

/* Maslahat kartasi */
.advice {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 260px;
}
.adv-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.who {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 800;
  font-size: 15px;
  padding: 7px 12px;
  border-radius: 12px;
  transition: background 0.3s, color 0.3s;
}
.who.w {
  background: linear-gradient(135deg, #ffffff, #e3ecf5);
  color: #1c2733;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08);
}
.who.b {
  background: linear-gradient(135deg, #3a4654, #151c24);
  color: #fff;
}
.thinking {
  margin-left: auto;
  font-size: 13px;
  color: var(--accent);
  display: flex;
  align-items: center;
  gap: 6px;
}
.knight {
  display: inline-block;
  font-size: 18px;
  animation: knightHop 0.9s var(--ease) infinite;
}
@keyframes knightHop {
  0%,
  100% {
    transform: translateY(0) rotate(0);
  }
  40% {
    transform: translateY(-6px) rotate(-12deg);
  }
}
.ev {
  margin-left: auto;
  font-family: ui-monospace, monospace;
  font-weight: 700;
  background: var(--soft);
  padding: 4px 9px;
  border-radius: 9px;
}
.warn {
  display: flex;
  gap: 10px;
  padding: 12px;
  border-radius: 14px;
  background: rgba(230, 180, 34, 0.12);
  border: 1px solid rgba(230, 180, 34, 0.35);
  animation: fadeUp 0.4s var(--ease);
}
.warn.over {
  background: var(--accent-soft);
  border-color: color-mix(in srgb, var(--accent) 35%, transparent);
}
.warn span {
  font-size: 22px;
}
.warn p {
  margin: 2px 0 0;
  line-height: 1.45;
}
.adv-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: opacity 0.25s;
}
.adv-body.stale {
  opacity: 0.5;
}
.bestbox {
  padding: 14px;
  border-radius: 16px;
  background: var(--grad-soft);
  border: 1px solid color-mix(in srgb, var(--accent) 22%, transparent);
}
.label {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}
.bm {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin: 2px 0 4px;
}
.bm-san {
  font-size: 34px;
  font-weight: 900;
  letter-spacing: -0.5px;
  animation: pop 0.45s var(--spring) both;
}
.bm-san.s0 {
  color: #2ea043;
}
.bm-san.s1 {
  color: #2aabee;
}
.bm-san.s2 {
  color: #8b6cf0;
}
.bm-ev {
  font-family: ui-monospace, monospace;
  font-weight: 700;
  color: var(--muted);
}
.bm-desc {
  margin: 0;
  line-height: 1.45;
}
.reasons {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.reasons li {
  display: flex;
  gap: 8px;
  line-height: 1.45;
  background: var(--soft);
  padding: 9px 11px;
  border-radius: 12px;
  animation: fadeUp 0.45s var(--ease) both;
}
.evalw {
  margin: 0;
  font-size: 13px;
}
.line {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
}
.lchip {
  font-size: 13px;
  padding: 3px 8px;
  border-radius: 8px;
  font-weight: 600;
  animation: pop 0.35s var(--spring) both;
}
.lchip.w {
  background: #fff;
  color: #1c2733;
  box-shadow: inset 0 0 0 1px var(--border);
}
.lchip.b {
  background: #253341;
  color: #eef3f8;
}
.threat {
  display: flex;
  gap: 8px;
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(229, 72, 77, 0.1);
  border: 1px solid rgba(229, 72, 77, 0.3);
  line-height: 1.45;
}
.tip {
  display: flex;
  gap: 8px;
  font-size: 14px;
  line-height: 1.45;
  background: var(--soft);
  border-left: 3px solid var(--accent);
  padding: 10px 12px;
  border-radius: 10px;
  margin: 0;
}
.play {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 44px;
}
.opts {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.opt {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  padding: 9px 12px;
  border-radius: 12px;
  background: var(--soft);
  border: 1.5px solid transparent;
}
.opt.on {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.opt .tag {
  margin-left: auto;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 99px;
}
.tag.best {
  background: rgba(46, 160, 67, 0.15);
  color: #2ea043;
}
.tag.eq {
  background: var(--accent-soft);
  color: var(--accent);
}
.tag.worse {
  background: rgba(232, 130, 42, 0.14);
  color: #e8822a;
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.c0 {
  background: #31b545;
}
.c1 {
  background: #2aabee;
}
.c2 {
  background: #a78bfa;
}
.legend {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.legend span {
  display: flex;
  align-items: center;
  gap: 5px;
}
.legend i {
  width: 14px;
  height: 4px;
  border-radius: 2px;
  display: inline-block;
}
.legend i.cr {
  background: #e5484d;
}
.skel-lines {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.skel-lines span {
  height: 16px;
  border-radius: 8px;
  background: linear-gradient(90deg, var(--soft) 0%, var(--soft-2) 50%, var(--soft) 100%);
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
.skel-lines span:first-child {
  height: 60px;
}
.paste {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ps-head {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--accent);
}
.ps-head b {
  color: var(--text);
}
.ps-head .sm {
  margin-left: auto;
  padding: 5px 10px;
  font-size: 13px;
}
.paste textarea {
  font-size: 13px;
}
.paste .primary {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 42px;
}
.perr,
.pok {
  margin: 0;
  font-size: 13px;
  padding: 8px 10px;
  border-radius: 10px;
  line-height: 1.4;
  animation: fadeUp 0.3s var(--ease);
}
.perr {
  background: rgba(230, 180, 34, 0.13);
  border: 1px solid rgba(230, 180, 34, 0.35);
}
.pok {
  background: rgba(49, 181, 69, 0.12);
  color: #1f9a35;
}
.line-card {
  margin-left: 32px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
}
.lc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.lc-nav {
  display: flex;
  gap: 2px;
}
.lc-nav button {
  padding: 5px 9px;
  background: transparent;
  font-size: 14px;
}
.lc-nav button:hover:not(:disabled) {
  background: var(--accent-soft);
  color: var(--accent);
}
.lchips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-height: 120px;
  overflow-y: auto;
}
.lmv {
  font-size: 13px;
  padding: 3px 8px;
  border-radius: 8px;
  background: var(--soft);
  font-weight: 600;
}
.lmv.after {
  opacity: 0.45;
}
.lmv.cur {
  background: var(--grad);
  color: #fff;
  opacity: 1;
  box-shadow: var(--glow);
}
.lmv.start {
  font-weight: 500;
  color: var(--muted);
}
.lmv.start.cur {
  color: #fff;
}
.full {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
}
@media (max-width: 899px) {
  .line-card,
  .turn-toggle,
  .toolbar,
  .palette,
  .fen {
    margin-left: 0;
  }
  /* Telefon: ixcham — maslahat taxtadan keyin darhol, ortiqcha matnsiz */
  .cols,
  .left,
  .right {
    gap: 8px;
  }
  .advice {
    order: -1;
  }
  .fen,
  .legend,
  .evalw,
  .line .muted.small,
  .palette > p,
  .lg {
    display: none;
  }
  .turn-toggle {
    padding: 3px;
    border-radius: 12px;
  }
  .tt-pill {
    top: 3px;
    bottom: 3px;
    left: 3px;
    width: calc(50% - 3px);
    border-radius: 9px;
  }
  .turn-toggle button {
    padding: 7px;
    font-size: 13px;
  }
  .toolbar {
    flex-wrap: nowrap;
    gap: 6px;
  }
  .mode {
    min-width: 0;
    padding: 3px;
    border-radius: 12px;
  }
  .m-pill {
    top: 3px;
    bottom: 3px;
    left: 3px;
    width: calc(50% - 3px);
    border-radius: 9px;
  }
  .mode button {
    padding: 7px 2px;
    font-size: 12.5px;
  }
  .acts {
    padding: 3px;
    gap: 2px;
    border-radius: 12px;
  }
  .acts button {
    width: 32px;
    padding: 6px 0;
  }
  .paste textarea {
    min-height: 0;
    height: 58px;
  }
  .who {
    display: none;
  }
  .adv-head {
    justify-content: flex-end;
  }
  .bestbox {
    padding: 10px 12px;
    border-radius: 13px;
  }
  .bm-san {
    font-size: 26px;
  }
  .reasons li {
    font-size: 13px;
    line-height: 1.35;
  }
}
</style>
