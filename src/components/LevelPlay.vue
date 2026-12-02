<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { Chess } from 'chess.js'
import BoardView from './BoardView.vue'
import Icon from './Icon.vue'
import { THEMES, WORLD_STYLE, puzzleSide, completeLevel, starsOf } from '../services/puzzles.js'

const props = defineProps({
  level: { type: Object, required: true },
  levelNo: { type: Number, required: true },
  hasNext: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'next'])

const theme = computed(() => THEMES[props.level.theme] || THEMES.mix)
const style = computed(() => WORLD_STYLE[props.level.worldId] || WORLD_STYLE.w1)

const pIdx = ref(0)
const fen = ref('')
const step = ref(0) // moves[] dagi navbatdagi indeks
const lastMove = ref(null)
const status = ref('intro') // intro | wait | opp | correct | wrong | solved | shown | done
const message = ref('')
const hintLevel = ref(0)
const errors = ref(0) // butun daraja bo'yicha: xato + maslahat (+3 yechimni ko'rish uchun)
const results = ref([]) // har bir topishmoq: 'clean' | 'helped' | 'shown'
const curHelped = ref(false)
const curShown = ref(false)
const earned = ref(0)
let timers = []

const puzzle = computed(() => props.level.puzzles[pIdx.value])
const moves = computed(() => puzzle.value.moves.split(' '))
const side = computed(() => puzzleSide(puzzle.value))
const expected = computed(() => moves.value[step.value] || null)
const sideName = computed(() => (side.value === 'w' ? 'Oqlar' : 'Qoralar'))

function later(fn, ms) {
  const t = setTimeout(fn, ms)
  timers.push(t)
}
function clearTimers() {
  timers.forEach(clearTimeout)
  timers = []
}

function applyUci(uci) {
  const c = new Chess(fen.value)
  const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' })
  fen.value = c.fen()
  lastMove.value = { from: m.from, to: m.to }
  return m
}

function startPuzzle() {
  clearTimers()
  fen.value = puzzle.value.fen
  step.value = 0
  lastMove.value = null
  hintLevel.value = 0
  curHelped.value = false
  curShown.value = false
  status.value = 'opp'
  message.value = ''
  // Raqibning birinchi yurishi (topishmoq shundan keyin boshlanadi)
  later(() => {
    applyUci(moves.value[0])
    step.value = 1
    status.value = 'wait'
    message.value = `${sideName.value} yuradi — eng yaxshi yurishni toping.`
  }, 650)
}

function accept(m) {
  if (status.value !== 'wait' && status.value !== 'wrong') return false
  const uci = m.from + m.to + (m.promotion || '')
  const exp = expected.value
  if (!exp) return false
  if (uci === exp || (uci.slice(0, 4) === exp.slice(0, 4) && !exp[4])) return true
  // Mat bilan tugaydigan boshqa yurish ham to'g'ri hisoblanadi
  const c = new Chess(fen.value)
  try {
    c.move({ from: m.from, to: m.to, promotion: m.promotion || 'q' })
    if (c.isCheckmate()) return true
  } catch {
    /* e'tiborsiz */
  }
  return false
}

function onMove(mv) {
  const uci = mv.from + mv.to + (mv.promotion || '')
  const c = new Chess(fen.value)
  const m = c.move({ from: mv.from, to: mv.to, promotion: mv.promotion || 'q' })
  fen.value = c.fen()
  lastMove.value = { from: m.from, to: m.to }
  hintLevel.value = 0
  step.value++
  if (c.isCheckmate() || step.value >= moves.value.length) {
    solvedPuzzle(c.isCheckmate() ? 'Mat! 🎉' : "To'g'ri! 🎉")
    return
  }
  status.value = 'opp'
  message.value = "To'g'ri! Raqib javob bermoqda…"
  later(() => {
    applyUci(moves.value[step.value])
    step.value++
    status.value = 'wait'
    message.value = 'Davom eting — keyingi eng yaxshi yurish?'
  }, 550)
  void uci
}

function onReject(mv) {
  errors.value++
  curHelped.value = true
  status.value = 'wrong'
  message.value = `${mv.san} — to'g'ri emas. Yana urinib ko'ring!`
}

function solvedPuzzle(text) {
  status.value = curShown.value ? 'shown' : 'solved'
  message.value = curShown.value ? 'Yechim ko\'rsatildi.' : text
  results.value[pIdx.value] = curShown.value ? 'shown' : curHelped.value ? 'helped' : 'clean'
}

function hint() {
  if (status.value !== 'wait' && status.value !== 'wrong') return
  if (hintLevel.value < 2) {
    hintLevel.value++
    errors.value++
    curHelped.value = true
  }
}
function showSolution() {
  if (status.value !== 'wait' && status.value !== 'wrong') return
  clearTimers()
  curShown.value = true
  errors.value += 3
  status.value = 'opp'
  message.value = "Yechim ko'rsatilmoqda…"
  const play = () => {
    if (step.value >= moves.value.length) {
      solvedPuzzle('')
      return
    }
    applyUci(moves.value[step.value])
    step.value++
    later(play, 700)
  }
  later(play, 300)
}

function nextPuzzle() {
  if (pIdx.value < props.level.puzzles.length - 1) {
    pIdx.value++
    startPuzzle()
  } else {
    finishLevel()
  }
}
function finishLevel() {
  const e = errors.value
  const shown = results.value.filter((r) => r === 'shown').length
  let stars = e === 0 ? 3 : e <= 2 ? 2 : 1
  if (shown >= Math.ceil(props.level.puzzles.length / 2)) stars = 1
  earned.value = stars
  completeLevel(props.level.id, stars)
  status.value = 'done'
}
function restart() {
  pIdx.value = 0
  errors.value = 0
  results.value = []
  earned.value = 0
  startPuzzle()
}

const hintSquare = computed(() => (hintLevel.value >= 1 && expected.value && status.value !== 'opp' ? expected.value.slice(0, 2) : null))
const arrow = computed(() =>
  hintLevel.value >= 2 && expected.value && status.value !== 'opp'
    ? { from: expected.value.slice(0, 2), to: expected.value.slice(2, 4) }
    : null
)
const movable = computed(() => (status.value === 'wait' || status.value === 'wrong' ? side.value : null))
const best = computed(() => starsOf(props.level.id))

const PIECES = Array.from({ length: 22 }, (_, i) => ({
  x: Math.cos((i / 22) * Math.PI * 2) * (90 + (i % 3) * 30),
  y: Math.sin((i / 22) * Math.PI * 2) * (70 + (i % 4) * 20) - 30,
  c: ['#2aabee', '#6fd1ff', '#31b545', '#ffd84a', '#ff6b9a', '#a78bfa'][i % 6],
  r: (i * 47) % 360,
}))

onMounted(startPuzzle)
onBeforeUnmount(clearTimers)
</script>

<template>
  <div class="lp">
    <div class="lp-top">
      <button class="ghost back" @click="emit('close')"><Icon name="back" :size="18" /> Xarita</button>
      <div class="lp-title">
        <span class="lvl" :style="{ background: style.grad }">{{ levelNo }}</span>
        <div>
          <b>{{ theme.icon }} {{ theme.name }}</b>
          <small class="muted">{{ level.worldName }} · {{ levelNo }}-daraja</small>
        </div>
      </div>
    </div>

    <div class="cols">
      <div class="left">
        <div class="board-box" :class="{ shake: status === 'wrong' }">
          <BoardView
            :key="'b' + pIdx"
            :fen="fen || puzzle.fen"
            :orientation="side"
            :last-move="lastMove"
            :arrow="arrow"
            :hint-square="hintSquare"
            :movable="movable"
            :accept="accept"
            @move="onMove"
            @reject="onReject"
          />
        </div>
      </div>

      <div class="right">
        <section class="card panel">
          <div class="dots">
            <span
              v-for="(p, i) in level.puzzles"
              :key="p.id"
              class="pd"
              :class="[results[i] || '', { cur: i === pIdx && status !== 'done' }]"
            ></span>
            <span class="muted small">{{ Math.min(pIdx + 1, level.puzzles.length) }}/{{ level.puzzles.length }}</span>
          </div>

          <template v-if="status !== 'done'">
            <p class="theme-desc">{{ theme.desc }}</p>
            <div class="turn" :class="side">
              <span class="sw" :class="side"></span>{{ sideName }} yuradi
              <span class="muted rt">reyting {{ puzzle.rating }}</span>
            </div>
            <Transition name="fade" mode="out-in">
              <p
                v-if="message"
                :key="message"
                class="msg"
                :class="{ ok: status === 'solved', bad: status === 'wrong', info: status === 'shown' || status === 'opp' }"
              >
                {{ message }}
              </p>
            </Transition>
            <div class="btns">
              <template v-if="status === 'solved' || status === 'shown'">
                <button class="primary wide" @click="nextPuzzle">
                  {{ pIdx < level.puzzles.length - 1 ? 'Keyingi topishmoq ▶' : 'Darajani yakunlash ✓' }}
                </button>
              </template>
              <template v-else>
                <button :disabled="status === 'opp'" @click="hint">💡 Maslahat</button>
                <button :disabled="status === 'opp'" @click="showSolution">👁 Yechim</button>
              </template>
            </div>
            <p class="muted small rule">
              Maslahat yoki xato yulduzni kamaytiradi. Xatosiz yechsangiz — ⭐⭐⭐
            </p>
          </template>

          <!-- Daraja yakuni -->
          <div v-else class="done">
            <div class="confetti" aria-hidden="true">
              <i v-for="(c, i) in PIECES" :key="i" :style="{ '--x': c.x + 'px', '--y': c.y + 'px', '--r': c.r + 'deg', background: c.c }"></i>
            </div>
            <h2>Daraja yakunlandi!</h2>
            <div class="stars">
              <span v-for="n in 3" :key="n" class="star" :class="{ on: n <= earned }" :style="{ animationDelay: 0.2 + n * 0.25 + 's' }">★</span>
            </div>
            <p class="muted">
              {{ earned === 3 ? 'Mukammal! Bitta ham xato qilmadingiz.' : earned === 2 ? 'Juda yaxshi! Biroz yordam bilan yechdingiz.' : "Yakunladingiz! 3 yulduz uchun qayta urinib ko'ring." }}
            </p>
            <p v-if="best > earned" class="muted small">Eng yaxshi natijangiz saqlanib qoldi: {{ best }} ★</p>
            <div class="done-btns">
              <button v-if="hasNext" class="primary" @click="emit('next')">Keyingi daraja ▶</button>
              <button @click="restart">↻ Qayta o'ynash</button>
              <button class="ghost" @click="emit('close')">Xaritaga</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lp {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lp-top {
  display: flex;
  align-items: center;
  gap: 12px;
}
.back {
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
}
.lp-title {
  display: flex;
  align-items: center;
  gap: 10px;
}
.lp-title div {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}
.lp-title small {
  font-size: 12px;
}
.lvl {
  width: 40px;
  height: 40px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  color: #fff;
  font-weight: 800;
  box-shadow: 0 8px 18px -8px rgba(0, 0, 0, 0.4);
}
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
  }
  .right {
    flex: 1;
    min-width: 0;
  }
}
.board-box.shake {
  animation: shake 0.45s var(--ease);
}
.panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 260px;
  position: relative;
  overflow: hidden;
}
.dots {
  display: flex;
  align-items: center;
  gap: 6px;
}
.pd {
  width: 26px;
  height: 8px;
  border-radius: 99px;
  background: var(--soft-2);
  transition: background 0.3s, transform 0.3s var(--spring);
}
.pd.cur {
  background: var(--accent);
  transform: scaleY(1.3);
}
.pd.clean {
  background: #31b545;
}
.pd.helped {
  background: #ffc94a;
}
.pd.shown {
  background: #e5484d;
}
.small {
  font-size: 12px;
  margin: 0;
}
.dots .small {
  margin-left: auto;
}
.theme-desc {
  margin: 0;
  line-height: 1.5;
  background: var(--grad-soft);
  border: 1px solid color-mix(in srgb, var(--accent) 22%, transparent);
  padding: 10px 12px;
  border-radius: 12px;
}
.turn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 800;
  padding: 8px 12px;
  border-radius: 12px;
  align-self: flex-start;
}
.turn.w {
  background: linear-gradient(135deg, #ffffff, #e3ecf5);
  color: #1c2733;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08);
}
.turn.b {
  background: linear-gradient(135deg, #3a4654, #151c24);
  color: #fff;
}
.turn .rt {
  font-weight: 500;
  font-size: 12px;
  margin-left: 6px;
}
.turn.b .rt {
  color: #b7c4d1;
}
.sw {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  border: 1px solid rgba(0, 0, 0, 0.25);
}
.sw.w {
  background: #fff;
}
.sw.b {
  background: #1d232a;
  border-color: rgba(255, 255, 255, 0.3);
}
.msg {
  margin: 0;
  padding: 11px 12px;
  border-radius: 12px;
  font-weight: 650;
  background: var(--soft);
}
.msg.ok {
  background: linear-gradient(135deg, rgba(76, 217, 100, 0.2), rgba(49, 181, 69, 0.1));
  color: #1f9a35;
  animation: pop 0.5s var(--spring);
}
.msg.bad {
  background: rgba(229, 72, 77, 0.12);
  color: #d63c3c;
}
.msg.info {
  background: var(--accent-soft);
}
.btns {
  display: flex;
  gap: 8px;
}
.btns button {
  flex: 1;
}
.btns .wide {
  height: 46px;
}
.done {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  padding: 10px 0;
  position: relative;
}
.done h2 {
  margin: 0;
  font-size: 22px;
}
.stars {
  display: flex;
  gap: 8px;
}
.star {
  font-size: 46px;
  color: var(--soft-2);
  animation: pop 0.6s var(--spring) both;
}
.star.on {
  color: #ffc83d;
  text-shadow: 0 4px 16px rgba(255, 200, 61, 0.6);
}
.done p {
  margin: 0;
}
.done-btns {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  margin-top: 6px;
}
.confetti {
  position: absolute;
  left: 50%;
  top: 40%;
  pointer-events: none;
}
.confetti i {
  position: absolute;
  width: 8px;
  height: 12px;
  border-radius: 2px;
  opacity: 0;
  animation: burst 1.3s var(--ease) forwards;
}
@keyframes burst {
  0% {
    transform: translate(0, 0) rotate(0) scale(0.4);
    opacity: 1;
  }
  75% {
    opacity: 1;
  }
  100% {
    transform: translate(var(--x), calc(var(--y) + 50px)) rotate(calc(var(--r) + 360deg)) scale(1);
    opacity: 0;
  }
}
@media (max-width: 899px) {
  .rule {
    display: none;
  }
}
</style>
