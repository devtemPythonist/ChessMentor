<script setup>
import { onMounted, onBeforeUnmount, ref, watch, computed } from 'vue'
import { Chessboard, BORDER_TYPE, INPUT_EVENT_TYPE } from 'cm-chessboard/src/Chessboard.js'
import { Markers } from 'cm-chessboard/src/extensions/markers/Markers.js'
import { Arrows, ARROW_TYPE } from 'cm-chessboard/src/extensions/arrows/Arrows.js'
import { Chess } from 'chess.js'
import { injectBoardSprites } from '../services/sprites.js'

const props = defineProps({
  fen: { type: String, required: true },
  orientation: { type: String, default: 'w' },
  lastMove: { type: Object, default: null }, // {from,to}
  arrow: { type: Object, default: null }, // {from,to}
  badge: { type: Object, default: null }, // {square, sym, color}
  hintSquare: { type: String, default: null },
  movable: { type: String, default: null }, // 'w' | 'b' | 'both' | null
  arrows: { type: Array, default: () => [] }, // [{from,to,type:'success'|'info'|'warning'|'danger'|'secondary'}]
  free: { type: Boolean, default: false }, // erkin rejim: qoidasiz surish
  placing: { type: Boolean, default: false }, // katakni bosib dona qo'yish rejimi
  accept: { type: Function, default: null }, // (move) => boolean: false bo'lsa dona joyiga qaytadi
})
const emit = defineEmits(['move', 'square', 'reject'])

const MARK_LAST = { class: 'marker-last', slice: 'markerSquare' }
const MARK_HINT = { class: 'marker-hint', slice: 'markerCircle' }
// Chess.com uslubidagi tanlash: tanlangan katak + yurish mumkin bo'lgan nuqtalar
const MARK_SEL = { class: 'marker-sel', slice: 'markerSquare' }
const MARK_DOT = { class: 'marker-move', slice: 'markerDot' }
const MARK_CAP = { class: 'marker-capture', slice: 'markerCircle' }

function clearSelection() {
  if (!board) return
  board.removeMarkers(MARK_SEL)
  board.removeMarkers(MARK_DOT)
  board.removeMarkers(MARK_CAP)
}
function showSelection(from, chess) {
  clearSelection()
  board.addMarker(MARK_SEL, from)
  if (!chess) return
  for (const m of chess.moves({ square: from, verbose: true })) {
    if (m.promotion && m.promotion !== 'q') continue
    board.addMarker(m.captured ? MARK_CAP : MARK_DOT, m.to)
  }
}

const ANIM_MS = 180
const el = ref(null)
let board = null
let positionChain = Promise.resolve()
let wantedFen = props.fen

function assetsUrl() {
  return new URL('cm-assets/', document.baseURI).href
}

function drawDecorations() {
  if (!board) return
  board.removeMarkers(MARK_LAST)
  board.removeMarkers(MARK_HINT)
  board.removeArrows()
  if (props.lastMove) {
    board.addMarker(MARK_LAST, props.lastMove.from)
    board.addMarker(MARK_LAST, props.lastMove.to)
  }
  if (props.hintSquare) board.addMarker(MARK_HINT, props.hintSquare)
  if (props.arrow) board.addArrow(ARROW_TYPE.success, props.arrow.from, props.arrow.to)
  for (const a of props.arrows || []) board.addArrow(ARROW_TYPE[a.type] || ARROW_TYPE.success, a.from, a.to)
}

function expand(fen) {
  return fen
    .split(' ')[0]
    .replace(/\d/g, (d) => '.'.repeat(+d))
    .replace(/\//g, '')
}
function diffSquares(a, b) {
  const x = expand(a)
  const y = expand(b)
  let n = 0
  for (let i = 0; i < 64; i++) if (x[i] !== y[i]) n++
  return n
}

function inputHandler(event) {
  if (event.type === INPUT_EVENT_TYPE.moveInputCanceled || event.type === INPUT_EVENT_TYPE.moveInputFinished) {
    clearSelection()
    return true
  }
  if (props.free) {
    if (event.type === INPUT_EVENT_TYPE.moveInputStarted) showSelection(event.squareFrom, null)
    if (event.type === INPUT_EVENT_TYPE.validateMoveInput) {
      if (event.squareFrom === event.squareTo) return false
      queueMicrotask(() => emit('move', { from: event.squareFrom, to: event.squareTo, free: true }))
      return true
    }
    return true
  }
  const chess = new Chess(props.fen)
  if (event.type === INPUT_EVENT_TYPE.moveInputStarted) {
    const ok = chess.moves({ square: event.squareFrom }).length > 0
    if (ok) showSelection(event.squareFrom, chess)
    else clearSelection()
    return ok
  }
  if (event.type === INPUT_EVENT_TYPE.validateMoveInput) {
    try {
      const m = chess.move({ from: event.squareFrom, to: event.squareTo, promotion: 'q' })
      if (props.accept && !props.accept(m)) {
        queueMicrotask(() => emit('reject', { from: m.from, to: m.to, san: m.san }))
        return false
      }
      // Pozitsiyani ota-komponent yangilaydi (rokirovka, an passan uchun ham to'g'ri)
      queueMicrotask(() => emit('move', { from: m.from, to: m.to, promotion: m.promotion, san: m.san }))
      return true
    } catch {
      return false
    }
  }
  return true
}

function applyMovable() {
  if (!board) return
  clearSelection()
  if (board.isMoveInputEnabled()) board.disableMoveInput()
  if (props.movable && !props.placing)
    board.enableMoveInput(inputHandler, props.movable === 'both' ? undefined : props.movable)
}

function onBoardClick(e) {
  if (!props.placing || !el.value) return
  const r = el.value.getBoundingClientRect()
  const col = Math.floor(((e.clientX - r.left) / r.width) * 8)
  const row = Math.floor(((e.clientY - r.top) / r.height) * 8)
  if (col < 0 || col > 7 || row < 0 || row > 7) return
  const file = props.orientation === 'w' ? col : 7 - col
  const rank = props.orientation === 'w' ? 8 - row : row + 1
  emit('square', String.fromCharCode(97 + file) + rank)
}

onMounted(() => {
  injectBoardSprites()
  board = new Chessboard(el.value, {
    position: props.fen,
    orientation: props.orientation,
    assetsUrl: assetsUrl(),
    style: {
      cssClass: 'blue',
      borderType: BORDER_TYPE.none,
      showCoordinates: true,
      pieces: { file: 'pieces/standard.svg' },
      animationDuration: ANIM_MS,
    },
    extensions: [{ class: Markers, props: { autoMarkers: null } }, { class: Arrows }],
  })
  drawDecorations()
  applyMovable()
})

onBeforeUnmount(() => {
  board && board.destroy()
  board = null
})

watch(
  () => props.fen,
  (fen) => {
    wantedFen = fen
    // Pozitsiya o'zgarishlari ketma-ket bajariladi: animatsiya tugamasdan yangisi boshlanmaydi
    positionChain = positionChain.then(async () => {
      if (!board || wantedFen !== fen) return
      const cur = board.getPosition()
      if (expand(cur) === expand(fen)) return
      // Faqat bitta yurishlik o'zgarishda animatsiya; katta sakrashlar darhol chiziladi
      const animate = diffSquares(cur, fen) <= 4
      await board.setPosition(fen, animate)
      // cm-chessboard animatsiyasi to'liq tugashini kutamiz
      if (animate) await new Promise((r) => setTimeout(r, ANIM_MS + 40))
    })
  }
)
watch(
  () => props.orientation,
  (o) => board && board.setOrientation(o)
)
watch(
  () => [props.lastMove, props.arrow, props.hintSquare, props.arrows],
  () => drawDecorations(),
  { deep: true }
)
watch(
  () => [props.movable, props.placing, props.free],
  () => {
    positionChain = positionChain.then(() => applyMovable())
  }
)

const badgeStyle = computed(() => {
  const b = props.badge
  if (!b) return null
  const file = b.square.charCodeAt(0) - 97
  const rank = parseInt(b.square[1], 10) - 1
  const col = props.orientation === 'w' ? file : 7 - file
  const row = props.orientation === 'w' ? 7 - rank : rank
  return {
    left: `${((col + 1) / 8) * 100}%`,
    top: `${(row / 8) * 100}%`,
    background: b.color,
  }
})
</script>

<template>
  <div class="board-wrap" :class="{ placing }" @click="onBoardClick">
    <div ref="el" class="board"></div>
    <div v-if="badge" :key="badge.square + badge.sym" class="badge" :style="badgeStyle">{{ badge.sym }}</div>
  </div>
</template>

<style scoped>
.board-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
}
.board-wrap.placing {
  cursor: copy;
}
.board {
  width: 100%;
  height: 100%;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 18px 40px -16px rgba(20, 90, 150, 0.45), 0 0 0 1px var(--border);
}
.badge {
  position: absolute;
  transform: translate(-70%, -30%);
  min-width: 1.5em;
  height: 1.5em;
  padding: 0 0.25em;
  border-radius: 999px;
  color: #fff;
  font-weight: 700;
  font-size: clamp(10px, 2.6vw, 14px);
  line-height: 1.5em;
  text-align: center;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
  pointer-events: none;
  z-index: 5;
  border: 2px solid #fff;
  animation: badgePop 0.5s var(--spring) both;
}
@keyframes badgePop {
  0% {
    transform: translate(-70%, -30%) scale(0) rotate(-30deg);
  }
  100% {
    transform: translate(-70%, -30%) scale(1) rotate(0);
  }
}
</style>
