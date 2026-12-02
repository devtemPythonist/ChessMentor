<script>
import { reactive } from 'vue'
const state = reactive({ active: null }) // ochilgan daraja indeksi
</script>

<script setup>
import { computed, onMounted, onBeforeUnmount, nextTick, ref } from 'vue'
import Icon from '../components/Icon.vue'
import LevelPlay from '../components/LevelPlay.vue'
import {
  WORLDS,
  LEVELS,
  THEMES,
  WORLD_STYLE,
  MAX_STARS,
  starsOf,
  isUnlocked,
  totalStars,
  levelsDone,
  currentIndex,
  rankTitle,
} from '../services/puzzles.js'
import { useCountUp } from '../components/useCountUp.js'

const mapEl = ref(null)
const shownStars = useCountUp(() => totalStars.value)

// Har bir olam uchun darajalar va ularning xaritadagi o'rni (ilon izi)
const STEP = 104
// Xarita pastdan tepaga o'sadi: 1-daraja pastda, keyingilari yuqorida.
const worlds = computed(() =>
  WORLDS.map((w, wi) => {
    const list = LEVELS.filter((l) => l.worldId === w.id)
    const levels = list.map((l, i) => ({
      ...l,
      no: l.index + 1,
      x: 50 + Math.sin(i * 0.95) * 30,
      y: 56 + (list.length - 1 - i) * STEP,
      stars: starsOf(l.id),
      unlocked: isUnlocked(l.index),
      current: l.index === currentIndex.value && starsOf(l.id) === 0,
    }))
    const stars = levels.reduce((a, l) => a + l.stars, 0)
    return {
      ...w,
      num: wi + 1,
      style: WORLD_STYLE[w.id],
      levels,
      stars,
      maxStars: levels.length * 3,
      done: levels.filter((l) => l.stars > 0).length,
      unlocked: levels[0].unlocked,
      height: 56 + (levels.length - 1) * STEP + 70,
    }
  }).reverse()
)

// Tugunlarni bog'lovchi silliq yo'l (SVG, foizlarda)
function pathFor(w) {
  const pts = w.levels.map((l) => [l.x, l.y])
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const my = (y0 + y1) / 2
    d += ` C${x0},${my} ${x1},${my} ${x1},${y1}`
  }
  return d
}
function donePathFor(w) {
  const doneCount = w.levels.filter((l) => l.stars > 0).length
  if (doneCount < 1) return ''
  const sub = { ...w, levels: w.levels.slice(0, Math.min(w.levels.length, doneCount + 1)) }
  return sub.levels.length > 1 ? pathFor(sub) : ''
}

function open(l) {
  if (!l.unlocked) return
  state.active = l.index
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
function closeLevel() {
  state.active = null
  scrollToCurrent()
}
function nextLevel() {
  const n = state.active + 1
  state.active = n < LEVELS.length && isUnlocked(n) ? n : null
  if (state.active == null) scrollToCurrent()
}
async function scrollToCurrent(smooth = true) {
  await nextTick()
  setTimeout(() => {
    const el = mapEl.value?.querySelector('.node.current') || mapEl.value?.querySelector('.node.open:last-of-type')
    el?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' })
  }, smooth ? 350 : 60)
}
// Android "Orqaga" tugmasi: avval darajadan xaritaga qaytamiz
function onBack(e) {
  if (state.active != null) {
    e.preventDefault()
    closeLevel()
  }
}
onMounted(() => {
  if (state.active == null) scrollToCurrent(false)
  window.addEventListener('cm-back', onBack)
})
onBeforeUnmount(() => window.removeEventListener('cm-back', onBack))

const activeLevel = computed(() => (state.active == null ? null : LEVELS[state.active]))
</script>

<template>
  <div class="view">
    <Transition name="page" mode="out-in">
      <LevelPlay
        v-if="activeLevel"
        :key="activeLevel.id"
        :level="activeLevel"
        :level-no="activeLevel.index + 1"
        :has-next="activeLevel.index < LEVELS.length - 1"
        @close="closeLevel"
        @next="nextLevel"
      />

      <div v-else key="map" ref="mapEl" class="map-page">
        <div class="page-head fade-up">
          <span class="ph-ic" style="background: linear-gradient(135deg, #ffb347, #f26b3a)"><Icon name="target" /></span>
          <div>
            <h1>Mashqlar</h1>
            <p class="muted">Oddiydan murakkabga: istalgan darajani tanlang, yeching va yulduz to'plang.</p>
          </div>
        </div>

        <!-- Umumiy progress -->
        <section class="summary card fade-up" style="animation-delay: 0.05s">
          <div class="sum-star">
            <span class="big-star">★</span>
            <div>
              <b>{{ Math.round(shownStars) }}</b><small> / {{ MAX_STARS }}</small>
              <span class="muted">yulduz</span>
            </div>
          </div>
          <div class="sum-info">
            <span class="rank">{{ rankTitle(levelsDone) }}</span>
            <span class="muted small">{{ levelsDone }} / {{ LEVELS.length }} daraja</span>
            <div class="sbar"><i :style="{ width: (levelsDone / LEVELS.length) * 100 + '%' }"></i></div>
          </div>
          <button class="primary go" @click="open(LEVELS[currentIndex])">
            ▶ {{ currentIndex + 1 }}-daraja
          </button>
        </section>

        <!-- Olamlar -->
        <section
          v-for="(w, wi) in worlds"
          :key="w.id"
          class="world fade-up"
          :class="{ locked: !w.unlocked }"
          :style="{ animationDelay: 0.1 + wi * 0.05 + 's' }"
        >
          <div class="w-banner" :style="{ background: w.style.grad }">
            <span class="w-emoji">{{ w.style.emoji }}</span>
            <div class="w-txt">
              <small>{{ w.num }}-olam</small>
              <b>{{ w.name }}</b>
              <span>reyting {{ w.range[0] }}–{{ w.range[1] }}</span>
            </div>
            <div class="w-prog">
              <span>★ {{ w.stars }}/{{ w.maxStars }}</span>
              <div class="wbar"><i :style="{ width: (w.done / w.levels.length) * 100 + '%' }"></i></div>
            </div>
          </div>

          <div class="path" :style="{ height: w.height + 'px' }">
            <svg class="road" :viewBox="`0 0 100 ${w.height}`" preserveAspectRatio="none">
              <path :d="pathFor(w)" class="road-bg" />
              <path :d="pathFor(w)" class="road-dash" />
              <path v-if="donePathFor(w)" :d="donePathFor(w)" class="road-done" :style="{ stroke: w.style.color }" />
            </svg>

            <button
              v-for="l in w.levels"
              :key="l.id"
              class="node"
              :class="{ open: l.unlocked, done: l.stars > 0, current: l.current, perfect: l.stars === 3 }"
              :style="{ left: l.x + '%', top: l.y + 'px', '--c': w.style.color, '--g': w.style.grad }"
              :disabled="!l.unlocked"
              :title="(THEMES[l.theme] || THEMES.mix).name"
              @click="open(l)"
            >
              <span v-if="l.current" class="pawn">♞</span>
              <span class="disc">
                <span v-if="!l.unlocked" class="lock">🔒</span>
                <span v-else class="ic">{{ (THEMES[l.theme] || THEMES.mix).icon }}</span>
              </span>
              <span class="no">{{ l.no }}</span>
              <span class="lbl">{{ (THEMES[l.theme] || THEMES.mix).name }}</span>
              <span v-if="l.stars" class="st">
                <i v-for="n in 3" :key="n" :class="{ on: n <= l.stars }">★</i>
              </span>
            </button>
          </div>

        </section>

        <p class="muted small credit">Topishmoqlar: Lichess ochiq bazasi (CC0).</p>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.map-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.small {
  font-size: 12px;
}

/* Umumiy progress */
.summary {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
.sum-star {
  display: flex;
  align-items: center;
  gap: 10px;
}
.big-star {
  font-size: 40px;
  color: #ffc83d;
  text-shadow: 0 6px 18px rgba(255, 200, 61, 0.55);
  animation: floaty 3s ease-in-out infinite;
}
.sum-star b {
  font-size: 26px;
  font-weight: 800;
}
.sum-star small {
  color: var(--muted);
}
.sum-star div {
  display: flex;
  flex-direction: column;
  line-height: 1.1;
}
.sum-star div > span {
  font-size: 12px;
}
.sum-info {
  flex: 1;
  min-width: 150px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.rank {
  font-weight: 800;
  background: var(--grad);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.sbar,
.wbar {
  height: 8px;
  border-radius: 99px;
  background: var(--soft-2);
  overflow: hidden;
}
.sbar i,
.wbar i {
  display: block;
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, #ffd24a, #f29a1d);
  transition: width 0.8s var(--ease);
}
.go {
  height: 44px;
  padding: 0 18px;
}

/* Olam */
.world {
  position: relative;
  display: flex;
  flex-direction: column-reverse; /* olam sarlavhasi pastda — yo'l undan boshlanadi */
  border-radius: var(--r-lg);
  background: var(--card-glass);
  border: 1px solid var(--border);
  box-shadow: var(--shadow);
  overflow: hidden;
}
.w-banner {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  color: #fff;
  overflow: hidden;
}
.w-banner::after {
  content: '';
  position: absolute;
  inset: 0;
  background: repeating-conic-gradient(rgba(255, 255, 255, 0.08) 0 25%, transparent 0 50%) 0 0 / 36px 36px;
  mask-image: linear-gradient(90deg, transparent 30%, #000);
  -webkit-mask-image: linear-gradient(90deg, transparent 30%, #000);
  pointer-events: none;
}
.w-emoji {
  font-size: 30px;
  width: 50px;
  height: 50px;
  display: grid;
  place-items: center;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.22);
  border: 1px solid rgba(255, 255, 255, 0.35);
}
.w-txt {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
  flex: 1;
}
.w-txt small {
  font-size: 11px;
  opacity: 0.85;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  font-weight: 700;
}
.w-txt b {
  font-size: 20px;
}
.w-txt span {
  font-size: 12px;
  opacity: 0.9;
}
.w-prog {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
  font-weight: 700;
  font-size: 13px;
  min-width: 90px;
}
.w-prog .wbar {
  width: 90px;
  background: rgba(0, 0, 0, 0.18);
}
.w-prog .wbar i {
  background: #fff;
}

/* Yo'l */
.path {
  position: relative;
  max-width: 460px;
  margin: 0 auto;
}
.road {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.road path {
  fill: none;
  vector-effect: non-scaling-stroke;
  stroke-linecap: round;
}
.road-bg {
  stroke: var(--soft-2);
  stroke-width: 18;
}
.road-dash {
  stroke: var(--card);
  stroke-width: 3;
  stroke-dasharray: 2 10;
  opacity: 0.8;
}
.road-done {
  stroke-width: 10;
  opacity: 0.85;
}

/* Daraja tuguni */
.node {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  background: none;
  padding: 0;
  border: none;
  overflow: visible;
}
.node:hover:not(:disabled) {
  background: none;
  transform: translate(-50%, -50%) scale(1.06);
}
.node:active:not(:disabled) {
  transform: translate(-50%, -50%) scale(0.95);
}
.node:disabled {
  opacity: 1;
  cursor: not-allowed;
}
.disc {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 26px;
  background: var(--soft-2);
  color: var(--muted);
  box-shadow: 0 6px 0 rgba(0, 0, 0, 0.12), inset 0 -4px 0 rgba(0, 0, 0, 0.06);
  transition: transform 0.3s var(--spring);
}
.node.open .disc {
  background: var(--card);
  border: 3px solid var(--c);
  box-shadow: 0 6px 0 color-mix(in srgb, var(--c) 55%, #000), 0 12px 24px -10px var(--c);
}
.node.done .disc {
  background: var(--g);
  border-color: rgba(255, 255, 255, 0.6);
}
.node.perfect .disc {
  box-shadow: 0 6px 0 color-mix(in srgb, var(--c) 55%, #000), 0 0 0 4px rgba(255, 200, 61, 0.7), 0 12px 26px -8px #ffc83d;
}
.node.current .disc {
  background: var(--g);
  border-color: #fff;
  animation: pulse 1.6s ease-in-out infinite;
}
@keyframes pulse {
  0%,
  100% {
    box-shadow: 0 6px 0 color-mix(in srgb, var(--c) 55%, #000), 0 0 0 0 color-mix(in srgb, var(--c) 60%, transparent);
  }
  50% {
    box-shadow: 0 6px 0 color-mix(in srgb, var(--c) 55%, #000), 0 0 0 14px transparent;
  }
}
.ic {
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.2));
}
.lock {
  font-size: 20px;
  opacity: 0.7;
}
.no {
  position: absolute;
  top: -4px;
  right: -6px;
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  border-radius: 99px;
  background: var(--card);
  color: var(--text);
  font-size: 12px;
  font-weight: 800;
  display: grid;
  place-items: center;
  box-shadow: var(--shadow-sm);
  border: 1px solid var(--border);
}
.node:not(.open) .no {
  color: var(--muted);
}
.lbl {
  margin-top: 6px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  background: var(--card-glass);
  padding: 2px 8px;
  border-radius: 8px;
  color: var(--text);
}
.node:not(.open) .lbl {
  color: var(--muted);
}
.st {
  display: flex;
  gap: 1px;
  font-size: 15px;
  line-height: 1;
}
.st i {
  font-style: normal;
  color: var(--soft-2);
}
.st i.on {
  color: #ffc83d;
  text-shadow: 0 1px 4px rgba(255, 200, 61, 0.6);
}
.pawn {
  position: absolute;
  top: -40px;
  font-size: 30px;
  color: var(--c);
  filter: drop-shadow(0 4px 4px rgba(0, 0, 0, 0.25));
  animation: hopK 1.1s ease-in-out infinite;
  z-index: 2;
}
@keyframes hopK {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-8px);
  }
}

.credit {
  text-align: center;
  margin: 0;
}

/* Telefon: ixcham */
@media (max-width: 899px) {
  .map-page {
    gap: 10px;
  }
  .summary {
    gap: 10px;
    flex-wrap: nowrap;
    padding: 9px 10px;
  }
  .big-star {
    font-size: 26px;
  }
  .sum-star {
    gap: 6px;
  }
  .sum-star b {
    font-size: 18px;
  }
  .sum-star div > span {
    display: none;
  }
  .sum-info {
    min-width: 0;
    gap: 3px;
  }
  .rank {
    font-size: 13px;
  }
  .sum-info .small {
    font-size: 11px;
  }
  .sbar {
    height: 6px;
  }
  .go {
    height: 36px;
    padding: 0 12px;
    font-size: 13px;
    white-space: nowrap;
  }
  .w-banner {
    padding: 9px 12px;
    gap: 10px;
  }
  .w-emoji {
    width: 36px;
    height: 36px;
    font-size: 20px;
    border-radius: 11px;
  }
  .w-txt small {
    font-size: 10px;
  }
  .w-txt b {
    font-size: 15px;
  }
  .w-txt span {
    font-size: 11px;
  }
  .w-prog {
    min-width: 70px;
    font-size: 12px;
  }
  .w-prog .wbar {
    width: 70px;
    height: 6px;
  }
  .disc {
    width: 54px;
    height: 54px;
    font-size: 22px;
  }
  .no {
    min-width: 21px;
    height: 21px;
    font-size: 11px;
  }
  .lbl {
    margin-top: 4px;
    font-size: 11px;
    padding: 1px 6px;
  }
  .st {
    font-size: 13px;
  }
  .pawn {
    top: -34px;
    font-size: 26px;
  }
}
</style>
