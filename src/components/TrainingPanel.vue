<script setup>
import { ref, computed, watch, watchEffect, onBeforeUnmount } from 'vue'
import { Chess } from 'chess.js'
import { CLASSES, toWhiteEval, terminalEval, moverWin } from '../analysis/analyze.js'

const props = defineProps({
  puzzles: { type: Array, default: () => [] }, // xato/qo'pol xato yurishlar
  engine: { type: Object, required: true },
  initialResults: { type: Object, default: () => ({}) }, // key -> natija (saqlangan)
  showSource: { type: Boolean, default: false }, // o'yin manbasini ko'rsatish (Mashqlar bo'limi)
})
const emit = defineEmits(['board', 'result'])
const keyOf = (pz) => (pz && pz.id != null ? pz.id : pz && pz.ply)

const idx = ref(0)
const fen = ref('')
const lastMove = ref(null)
const status = ref('idle') // idle | checking | correct | good | wrong | revealed
const message = ref('')
const hintLevel = ref(0)
const usedHelp = ref(false)
const failed = ref(false)
const results = ref({ ...props.initialResults }) // key -> 'solved' | 'helped' | 'revealed'
let resetTimer = null
let token = 0

const p = computed(() => props.puzzles[idx.value] || null)
const done = computed(() => ['correct', 'good', 'revealed'].includes(status.value))
const solvedCount = computed(() => props.puzzles.filter((pz) => results.value[keyOf(pz)] === 'solved').length)
const sideName = computed(() => (p.value && p.value.color === 'w' ? 'Oqlar' : 'Qoralar'))
const moveLabel = computed(() => (p.value ? `${p.value.moveNo}-yurishda` : ''))

function load() {
  clearTimeout(resetTimer)
  token++
  if (!p.value) return
  fen.value = p.value.fenBefore
  lastMove.value = null
  status.value = 'idle'
  message.value = ''
  hintLevel.value = 0
  usedHelp.value = false
  failed.value = false
}
watch(() => [props.puzzles, idx.value], load, { immediate: true })

watchEffect(() => {
  if (!p.value) {
    emit('board', null)
    return
  }
  const best = p.value.bestUci
  emit('board', {
    fen: fen.value,
    orientation: p.value.color,
    movable: status.value === 'idle' || status.value === 'wrong' ? p.value.color : null,
    lastMove: lastMove.value,
    hintSquare: hintLevel.value >= 1 && best && !done.value ? best.slice(0, 2) : null,
    arrow:
      best && (hintLevel.value >= 2 || status.value === 'revealed')
        ? { from: best.slice(0, 2), to: best.slice(2, 4) }
        : null,
  })
})

function finish(kind) {
  const k = keyOf(p.value)
  if (results.value[k]) return
  let r = kind
  if (kind === 'solved' && (usedHelp.value || failed.value)) r = 'helped'
  results.value = { ...results.value, [k]: r }
  emit('result', k, r)
}

async function onUserMove(mv) {
  if (!p.value || done.value || status.value === 'checking') return
  clearTimeout(resetTimer)
  const puzzle = p.value
  const c = new Chess(fen.value)
  let m
  try {
    m = c.move({ from: mv.from, to: mv.to, promotion: mv.promotion || 'q' })
  } catch {
    return
  }
  fen.value = c.fen()
  lastMove.value = { from: m.from, to: m.to }
  const uci = m.from + m.to + (m.promotion || '')
  if (uci === puzzle.bestUci || c.isCheckmate()) {
    status.value = 'correct'
    message.value = `To'g'ri! 🎉 ${m.san} — eng yaxshi yurish.`
    finish('solved')
    return
  }
  status.value = 'checking'
  message.value = 'Tekshirilmoqda…'
  const my = ++token
  const term = terminalEval(c.fen())
  let ev = term
  if (!ev) {
    const r = await props.engine.analyze(c.fen(), { depth: 12 })
    ev = toWhiteEval(r.score, c.fen())
  }
  if (my !== token) return
  const drop = Math.max(0, moverWin(puzzle.evalBefore, puzzle.color) - moverWin(ev, puzzle.color))
  if (drop < 4) {
    status.value = 'good'
    message.value = `Yaxshi! ${m.san} ham kuchli yurish. (Dvigatel tanlovi: ${puzzle.bestSan})`
    finish('solved')
  } else {
    status.value = 'wrong'
    failed.value = true
    message.value = `${m.san} unchalik yaxshi emas. Yana urinib ko'ring!`
    resetTimer = setTimeout(() => {
      if (my !== token) return
      fen.value = puzzle.fenBefore
      lastMove.value = null
    }, 900)
  }
}

function hint() {
  if (done.value) return
  usedHelp.value = true
  hintLevel.value = Math.min(2, hintLevel.value + 1)
}
function reveal() {
  if (!p.value) return
  clearTimeout(resetTimer)
  token++
  usedHelp.value = true
  fen.value = p.value.fenBefore
  lastMove.value = null
  status.value = 'revealed'
  message.value = `Javob: ${p.value.bestSan}. Davomi: ${(p.value.bestPvSan || []).slice(0, 6).join(' ')}`
  finish('revealed')
}
function prev() {
  if (idx.value > 0) idx.value--
}
function next() {
  if (idx.value < props.puzzles.length - 1) idx.value++
}

onBeforeUnmount(() => {
  clearTimeout(resetTimer)
  emit('board', null)
})

const confetti = ref(0)
watch(status, (st) => {
  if (st === 'correct' || st === 'good') confetti.value++
})
const PIECES = Array.from({ length: 18 }, (_, i) => ({
  x: Math.cos((i / 18) * Math.PI * 2) * (60 + (i % 3) * 22),
  y: Math.sin((i / 18) * Math.PI * 2) * (40 + (i % 4) * 14) - 20,
  c: ['#2aabee', '#6fd1ff', '#31b545', '#ffd84a', '#ff6b9a'][i % 5],
  r: (i * 47) % 360,
}))

defineExpose({ onUserMove })
</script>

<template>
  <div class="train">
    <div v-if="!puzzles.length" class="empty">
      <div class="trophy">🏆</div>
      <p>Bu o'yinda sizning xato yoki qo'pol xato yurishlaringiz yo'q — mashq uchun pozitsiya topilmadi. Zo'r! 👏</p>
    </div>
    <template v-else>
      <div class="top">
        <span class="score">Yechildi: <b class="grad-text">{{ solvedCount }}</b> / {{ puzzles.length }}</span>
        <div class="steps">
          <button
            v-for="(pz, i) in puzzles"
            :key="keyOf(pz)"
            class="step"
            :class="[results[keyOf(pz)] || '', { cur: i === idx }]"
            :title="`Mashq ${i + 1}`"
            @click="idx = i"
          ></button>
        </div>
      </div>

      <Transition name="swap" mode="out-in">
        <div :key="idx" class="prompt">
          <span class="cls-pill" :style="{ background: CLASSES[p.cls].color, color: CLASSES[p.cls].color }"
            ><span style="color: #fff">{{ CLASSES[p.cls].sym }}</span></span
          >
          <p>
            <span v-if="showSource && p.source" class="src">{{ p.source }}<br /></span>
            {{ moveLabel }} siz <b>{{ p.san }}</b> o'ynagansiz
            (<span :style="{ color: CLASSES[p.cls].color, fontWeight: 700 }">{{ CLASSES[p.cls].label }}</span>).
            <b>{{ sideName }}</b> uchun yaxshiroq yurishni toping.
          </p>
        </div>
      </Transition>

      <div class="msg-wrap">
        <Transition name="fade" mode="out-in">
          <p
            v-if="message"
            :key="message"
            class="msg"
            :class="{ ok: status === 'correct' || status === 'good', bad: status === 'wrong', info: status === 'revealed' || status === 'checking' }"
          >
            <span v-if="status === 'checking'" class="mini-spin"></span>{{ message }}
          </p>
        </Transition>
        <div v-if="confetti" :key="confetti" class="confetti" aria-hidden="true">
          <i
            v-for="(c, i) in PIECES"
            :key="i"
            :style="{ '--x': c.x + 'px', '--y': c.y + 'px', '--r': c.r + 'deg', background: c.c }"
          ></i>
        </div>
      </div>
      <Transition name="fade">
        <p v-if="done && p.explain && p.explain.tip" class="tip"><span>💡</span>{{ p.explain.tip.replace(/^Maslahat:\s*/, '') }}</p>
      </Transition>
      <div class="btns">
        <button @click="hint" :disabled="done">💡 Maslahat</button>
        <button @click="reveal" :disabled="status === 'revealed'">👁 Javob</button>
        <button @click="prev" :disabled="idx === 0" class="sq">◀</button>
        <button @click="next" :disabled="idx >= puzzles.length - 1" class="primary">Keyingi ▶</button>
      </div>
      <p class="muted small">Donani bosib yoki sudrab yuring. Piyoda oxirgi qatorga yetganda avtomatik farzinga aylanadi.</p>
    </template>
  </div>
</template>

<style scoped>
.train {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.empty {
  text-align: center;
  padding: 10px;
}
.trophy {
  font-size: 46px;
  animation: floaty 3s ease-in-out infinite;
}
.top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.score {
  font-size: 15px;
  white-space: nowrap;
}
.score b {
  font-size: 20px;
  font-weight: 800;
}
.steps {
  max-height: 46px;
  overflow-y: auto;
  padding: 3px;
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  justify-content: flex-end;
}
.step {
  width: 12px;
  height: 12px;
  padding: 0;
  border-radius: 50%;
  background: var(--soft-2);
  transition: transform 0.3s var(--spring), background 0.3s;
}
.step:hover:not(:disabled) {
  transform: scale(1.25);
  background: var(--soft-2);
}
.step.cur {
  box-shadow: 0 0 0 3px var(--accent-soft), 0 0 0 1.5px var(--accent);
  transform: scale(1.15);
}
.step.solved {
  background: #31b545;
}
.step.helped {
  background: #ffc94a;
}
.step.revealed {
  background: #a3b2c0;
}
.prompt {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  background: var(--soft);
  padding: 10px 12px;
  border-radius: 14px;
}
.src {
  font-size: 12px;
  color: var(--muted);
  font-weight: 600;
}
.prompt p {
  margin: 0;
  line-height: 1.5;
}
.msg-wrap {
  position: relative;
  min-height: 4px;
}
.msg {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 12px;
  border-radius: 12px;
  margin: 0;
  font-weight: 650;
}
.msg.ok {
  background: linear-gradient(135deg, rgba(76, 217, 100, 0.2), rgba(49, 181, 69, 0.1));
  color: #1f9a35;
  animation: pop 0.5s var(--spring);
}
.msg.bad {
  background: rgba(229, 72, 77, 0.12);
  color: #d63c3c;
  animation: shake 0.45s var(--ease);
}
.msg.info {
  background: var(--accent-soft);
}
.mini-spin {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2.5px solid var(--soft-2);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
}
.confetti {
  position: absolute;
  left: 50%;
  top: 50%;
  pointer-events: none;
}
.confetti i {
  position: absolute;
  width: 8px;
  height: 12px;
  border-radius: 2px;
  opacity: 0;
  animation: burst 1.1s var(--ease) forwards;
}
@keyframes burst {
  0% {
    transform: translate(0, 0) rotate(0) scale(0.4);
    opacity: 1;
  }
  70% {
    opacity: 1;
  }
  100% {
    transform: translate(var(--x), calc(var(--y) + 40px)) rotate(calc(var(--r) + 360deg)) scale(1);
    opacity: 0;
  }
}
.tip {
  display: flex;
  gap: 8px;
  font-size: 14px;
  line-height: 1.45;
  background: var(--grad-soft);
  border: 1px solid color-mix(in srgb, var(--accent) 25%, transparent);
  padding: 10px 12px;
  border-radius: 12px;
  margin: 0;
}
.btns {
  display: grid;
  grid-template-columns: 1fr 1fr auto 1.2fr;
  gap: 6px;
}
.btns .sq {
  padding: 9px 14px;
}
.small {
  font-size: 12px;
  margin: 0;
}
@media (max-width: 420px) {
  .btns {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
