<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  games: { type: Array, default: () => [] },
})
const emit = defineEmits(['open'])

const PAGE = 24
const filter = ref('all')
const limit = ref(PAGE)
const FILTERS = [
  { key: 'all', label: 'Hammasi', color: 'var(--grad)' },
  { key: 'win', label: "G'alaba", color: 'linear-gradient(135deg, #7ed957, #2f9a44)' },
  { key: 'loss', label: "Mag'lubiyat", color: 'linear-gradient(135deg, #ff8a8a, #e0405a)' },
  { key: 'draw', label: 'Durang', color: 'linear-gradient(135deg, #b4c2cf, #6f8396)' },
]
const counts = computed(() => {
  const c = { all: props.games.length, win: 0, loss: 0, draw: 0 }
  for (const g of props.games) if (g.outcome) c[g.outcome]++
  return c
})
const fIdx = computed(() => FILTERS.findIndex((f) => f.key === filter.value))
const filtered = computed(() => (filter.value === 'all' ? props.games : props.games.filter((g) => g.outcome === filter.value)))
const shown = computed(() => filtered.value.slice(0, limit.value))
watch([filter, () => props.games], () => (limit.value = PAGE))

const winRate = computed(() => {
  const n = counts.value.win + counts.value.loss + counts.value.draw
  return n ? Math.round((counts.value.win / n) * 100) : null
})
// Donut diagramma uchun
const donut = computed(() => {
  const n = counts.value.win + counts.value.loss + counts.value.draw || 1
  const w = (counts.value.win / n) * 100
  const d = (counts.value.draw / n) * 100
  return `conic-gradient(#3ea34a 0 ${w}%, #a3b2c0 ${w}% ${w + d}%, #e0405a ${w + d}% 100%)`
})

const TIME_UZ = { bullet: 'Bullet', blitz: 'Blits', rapid: 'Rapid', daily: 'Kunlik', classical: 'Klassik' }
const TIME_IC = { bullet: '🚀', blitz: '⚡', rapid: '⏱', daily: '☀️', classical: '🏛' }
const OUT_UZ = { win: "G'alaba", loss: "Mag'lubiyat", draw: 'Durang' }
const OUT_IC = { win: '🏆', loss: '💔', draw: '🤝' }

function opponent(g) {
  return g.myColor === 'b' ? g.white : g.black
}
function me(g) {
  if (!g.myColor) return null
  return g.myColor === 'w' ? g.white : g.black
}
function fmtDate(t) {
  if (!t) return ''
  const d = new Date(t)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} · ${p(d.getHours())}:${p(d.getMinutes())}`
}
function initial(name) {
  return (name || '?').slice(0, 1).toUpperCase()
}
function hue(name) {
  let h = 0
  for (const c of name || '') h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}
</script>

<template>
  <section class="gc">
    <!-- Oy statistikasi -->
    <div v-if="winRate != null" class="stats">
      <div class="donut" :style="{ background: donut }">
        <span><b>{{ winRate }}%</b><small>g'alaba</small></span>
      </div>
      <div class="st-items">
        <div class="st w"><b>{{ counts.win }}</b><span>g'alaba</span></div>
        <div class="st d"><b>{{ counts.draw }}</b><span>durang</span></div>
        <div class="st l"><b>{{ counts.loss }}</b><span>mag'lubiyat</span></div>
      </div>
    </div>

    <!-- Filtrlar -->
    <div class="chips">
      <span class="chip-pill" :style="{ transform: `translateX(${fIdx * 100}%)`, background: FILTERS[fIdx].color }"></span>
      <button v-for="f in FILTERS" :key="f.key" class="chip" :class="{ on: filter === f.key }" @click="filter = f.key">
        {{ f.label }} <span class="cnt">{{ counts[f.key] }}</span>
      </button>
    </div>

    <p v-if="!shown.length" class="muted empty">Bu filtrda o'yin yo'q.</p>

    <TransitionGroup tag="ul" name="row" class="rows" appear>
      <li v-for="(g, i) in shown" :key="g.id" :style="{ '--i': i % PAGE }">
        <button class="row" :class="g.outcome || 'none'" @click="emit('open', g)">
          <span class="stripe" aria-hidden="true"></span>
          <span
            class="ava"
            :style="{ background: `linear-gradient(135deg, hsl(${hue(opponent(g).name)} 80% 68%), hsl(${(hue(opponent(g).name) + 50) % 360} 70% 48%))` }"
          >
            {{ initial(g.myColor ? opponent(g).name : g.white.name) }}
            <span v-if="g.myColor" class="side" :class="g.myColor === 'w' ? 'b' : 'w'"></span>
          </span>
          <span class="main">
            <span class="nm">
              <b>{{ g.myColor ? opponent(g).name : `${g.white.name} — ${g.black.name}` }}</b>
              <span v-if="g.myColor && opponent(g).rating" class="rt">{{ opponent(g).rating }}</span>
            </span>
            <span class="op">{{ g.opening || "Debyut nomi yo'q" }}</span>
            <span class="meta">
              <span v-if="g.timeClass" class="tc">{{ TIME_IC[g.timeClass] || '♟' }} {{ TIME_UZ[g.timeClass] || g.timeClass }}</span>
              <span>{{ fmtDate(g.endTime) }}</span>
              <span v-if="me(g)" class="mine"><i :class="g.myColor"></i>{{ me(g).rating }}</span>
            </span>
          </span>
          <span class="res">
            <span class="res-ic">{{ OUT_IC[g.outcome] || '♟' }}</span>
            <span class="res-tx">{{ OUT_UZ[g.outcome] || "Natija yo'q" }}</span>
          </span>
          <span class="go">›</span>
        </button>
      </li>
    </TransitionGroup>

    <button v-if="filtered.length > shown.length" class="more" @click="limit += PAGE">
      Yana ko'rsatish ({{ filtered.length - shown.length }})
    </button>
  </section>
</template>

<style scoped>
.gc {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* Statistika */
.stats {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 14px;
  border-radius: var(--r);
  background: var(--card-glass);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
}
.donut {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  flex: 0 0 76px;
  animation: spinIn 0.9s var(--ease) both;
}
@keyframes spinIn {
  from {
    transform: rotate(-120deg) scale(0.6);
    opacity: 0;
  }
}
.donut span {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--card);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1;
}
.donut b {
  font-size: 16px;
}
.donut small {
  font-size: 9px;
  color: var(--muted);
}
.st-items {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.st {
  border-radius: 14px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  color: #fff;
  box-shadow: 0 8px 18px -10px rgba(0, 0, 0, 0.4);
}
.st b {
  font-size: 22px;
  line-height: 1.1;
}
.st span {
  font-size: 11px;
  opacity: 0.9;
}
.st.w {
  background: linear-gradient(135deg, #7ed957, #2f9a44);
}
.st.d {
  background: linear-gradient(135deg, #b4c2cf, #6f8396);
}
.st.l {
  background: linear-gradient(135deg, #ff8a8a, #e0405a);
}

/* Filtrlar */
.chips {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  background: var(--card-glass);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 4px;
}
.chip-pill {
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  width: calc((100% - 8px) / 4);
  border-radius: 10px;
  box-shadow: 0 8px 18px -8px rgba(0, 0, 0, 0.35);
  transition: transform 0.45s var(--spring), background 0.3s;
}
.chip {
  position: relative;
  z-index: 1;
  background: none;
  padding: 9px 4px;
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
}
.chip:hover:not(:disabled) {
  background: none;
  transform: none;
  color: var(--text);
}
.chip.on {
  color: #fff;
  font-weight: 700;
}
.cnt {
  font-size: 11px;
  opacity: 0.85;
}

/* Ro'yxat */
.rows {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.row-enter-active {
  transition: opacity 0.45s var(--ease), transform 0.45s var(--spring);
  transition-delay: calc(var(--i) * 25ms);
}
.row-enter-from {
  opacity: 0;
  transform: translateX(-16px);
}
.row-leave-active {
  display: none;
}
.row {
  --c1: #a3b2c0;
  --c2: #6f8396;
  --tint: rgba(163, 178, 192, 0.12);
  position: relative;
  overflow: hidden;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
  padding: 11px 14px 11px 18px;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: linear-gradient(90deg, var(--tint), transparent 70%), var(--card-glass);
  box-shadow: var(--shadow-sm);
}
.row.win {
  --c1: #7ed957;
  --c2: #2f9a44;
  --tint: rgba(62, 163, 74, 0.14);
}
.row.loss {
  --c1: #ff8a8a;
  --c2: #e0405a;
  --tint: rgba(224, 64, 90, 0.13);
}
.row.none {
  --c1: #4cc6ff;
  --c2: #1b8fd1;
  --tint: var(--accent-soft);
}
.row:hover:not(:disabled) {
  transform: translateX(4px);
  background: linear-gradient(90deg, var(--tint), transparent 85%), var(--card);
  box-shadow: var(--shadow);
  border-color: color-mix(in srgb, var(--c2) 40%, transparent);
}
.row:hover .go {
  transform: translateX(3px);
  color: var(--c2);
}
.stripe {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 6px;
  background: linear-gradient(180deg, var(--c1), var(--c2));
}
.ava {
  position: relative;
  width: 46px;
  height: 46px;
  flex: 0 0 46px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 19px;
  font-weight: 800;
  color: #fff;
  border: 2.5px solid var(--card);
  box-shadow: 0 0 0 2px var(--c2), 0 6px 14px -6px rgba(0, 0, 0, 0.4);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
}
.side {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 15px;
  height: 15px;
  border-radius: 5px;
  border: 2px solid var(--card);
}
.side.w {
  background: #f4f6f8;
}
.side.b {
  background: #1d232a;
}
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nm {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.nm b {
  font-size: 15.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rt {
  font-size: 11px;
  font-weight: 700;
  color: var(--c2);
  background: var(--tint);
  padding: 1px 7px;
  border-radius: 7px;
}
.op {
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--muted);
  flex-wrap: wrap;
}
.tc {
  background: var(--soft);
  padding: 1px 7px;
  border-radius: 6px;
}
.mine {
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 700;
  color: var(--text);
}
.mine i {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  border: 1px solid rgba(0, 0, 0, 0.3);
}
.mine i.w {
  background: #f4f6f8;
}
.mine i.b {
  background: #1d232a;
}
.res {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 99px;
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  background: linear-gradient(135deg, var(--c1), var(--c2));
  box-shadow: 0 6px 14px -8px var(--c2);
  white-space: nowrap;
}
.go {
  font-size: 24px;
  color: var(--muted);
  transition: transform 0.25s var(--spring), color 0.2s;
}
.more {
  align-self: center;
  padding: 10px 22px;
  font-weight: 700;
}
.empty {
  margin: 0;
}

@media (max-width: 520px) {
  .row {
    gap: 10px;
    padding: 10px 10px 10px 16px;
  }
  .ava {
    width: 40px;
    height: 40px;
    flex-basis: 40px;
    font-size: 16px;
  }
  .res-tx {
    display: none;
  }
  .res {
    padding: 6px 8px;
  }
  .go {
    display: none;
  }
  .stats {
    gap: 10px;
  }
  .st b {
    font-size: 18px;
  }
}
</style>
