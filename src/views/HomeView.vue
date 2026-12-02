<script setup>
import { computed } from 'vue'
import Icon from '../components/Icon.vue'
import { store } from '../services/store.js'
import { useCountUp } from '../components/useCountUp.js'
import { totalStars, MAX_STARS, currentIndex } from '../services/puzzles.js'

const emit = defineEmits(['go', 'open'])

const MENU = [
  {
    key: 'chesscom',
    icon: 'globe',
    title: 'Chesscom',
    desc: "Nikingizni kiriting — oxirgi o'yinlaringiz yuklanadi",
    grad: 'linear-gradient(135deg, #7ed957, #3ea34a)',
  },
  {
    key: 'review',
    icon: 'bulb',
    title: 'Keyingi yurish',
    desc: "Pozitsiyani tuzing — eng yaxshi yurishni izoh bilan ko'rsatamiz",
    grad: 'linear-gradient(135deg, #4cc6ff, #1b8fd1)',
  },
  {
    key: 'tasks',
    icon: 'target',
    title: 'Mashqlar',
    desc: "Darajalar xaritasi: oddiydan murakkabga, yulduz to'plang",
    grad: 'linear-gradient(135deg, #ffb347, #f26b3a)',
  },
  {
    key: 'history',
    icon: 'history',
    title: 'Tarix',
    desc: "Oldin tahlil qilingan o'yinlar",
    grad: 'linear-gradient(135deg, #a78bfa, #6d5ae6)',
  },
  {
    key: 'settings',
    icon: 'settings',
    title: 'Sozlamalar',
    desc: "Tahlil chuqurligi, nik, ma'lumotlar",
    grad: 'linear-gradient(135deg, #9fb3c8, #5f7a94)',
  },
]


const avgAcc = computed(() => {
  const vals = store.history
    .map((h) => (h.game.myColor ? h.acc[h.game.myColor] : null))
    .filter((v) => v != null)
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null
})
const nGames = useCountUp(() => store.history.length)
const nSolved = useCountUp(() => totalStars.value)
const nAcc = useCountUp(() => avgAcc.value ?? 0)
const recent = computed(() => store.history.slice(0, 3))

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 5) return 'Xayrli tun'
  if (h < 12) return 'Xayrli tong'
  if (h < 18) return 'Xayrli kun'
  return 'Xayrli kech'
})
function badgeFor(key) {
  if (key === 'tasks') return `${currentIndex.value + 1}-daraja`
  if (key === 'history' && store.history.length) return store.history.length
  return null
}
function vsName(g) {
  if (!g.myColor) return `${g.white.name} — ${g.black.name}`
  return 'vs ' + (g.myColor === 'w' ? g.black.name : g.white.name)
}
</script>

<template>
  <div class="home">
    <section class="greet fade-up">
      <div>
        <p class="muted hi">{{ greeting }}{{ store.settings.username ? ', ' + store.settings.username : '' }} 👋</p>
        <h1>Bugun nimani <span class="grad-text">o'rganamiz?</span></h1>
      </div>
    </section>

    <section class="stats fade-up" style="animation-delay: 0.05s">
      <div class="stat">
        <span class="sv">{{ Math.round(nGames) }}</span>
        <span class="sl">tahlil qilingan o'yin</span>
      </div>
      <div class="stat">
        <span class="sv">★ {{ Math.round(nSolved) }}<small>/{{ MAX_STARS }}</small></span>
        <span class="sl">mashq yulduzlari</span>
      </div>
      <div class="stat">
        <span class="sv">{{ avgAcc == null ? '—' : nAcc.toFixed(1) + '%' }}</span>
        <span class="sl">o'rtacha aniqlik</span>
      </div>
    </section>

    <section class="menu">
      <button
        v-for="(m, i) in MENU"
        :key="m.key"
        class="tile"
        :class="'t-' + m.key"
        :style="{ animationDelay: 0.08 + i * 0.06 + 's' }"
        @click="emit('go', m.key)"
      >
        <span class="tile-ic" :style="{ background: m.grad }">
          <Icon :name="m.icon" :size="24" stroke="2.2" />
        </span>
        <span class="tile-txt">
          <b>{{ m.title }}</b>
          <span>{{ m.desc }}</span>
        </span>
        <span v-if="badgeFor(m.key)" class="tile-badge">{{ badgeFor(m.key) }}</span>
        <span class="tile-go"><Icon name="chevron" :size="18" /></span>
      </button>
    </section>

    <section v-if="recent.length" class="recent fade-up" style="animation-delay: 0.4s">
      <div class="rhead">
        <h2>Oxirgi tahlillar</h2>
        <button class="ghost sm" @click="emit('go', 'history')">Hammasi</button>
      </div>
      <button v-for="h in recent" :key="h.id" class="rrow" @click="emit('open', h.game)">
        <span class="rdot" :class="h.game.outcome || 'none'"></span>
        <span class="rmain">
          <b>{{ vsName(h.game) }}</b>
          <span class="muted">{{ h.game.opening || "Debyut nomi yo'q" }}</span>
        </span>
        <span v-if="h.game.myColor && h.acc[h.game.myColor] != null" class="racc">{{ h.acc[h.game.myColor].toFixed(1) }}%</span>
        <Icon name="chevron" :size="16" class="muted" />
      </button>
    </section>
  </div>
</template>

<style scoped>
.home {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.hi {
  margin: 0;
  font-weight: 600;
}
h1 {
  font-size: clamp(26px, 6.5vw, 38px);
  margin: 4px 0 0;
  letter-spacing: -0.8px;
  line-height: 1.1;
  font-weight: 800;
}
.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.stat {
  background: var(--card-glass);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid var(--border);
  border-radius: var(--r);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  box-shadow: var(--shadow-sm);
}
.sv {
  font-size: 22px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  background: var(--grad);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.sv small {
  font-size: 13px;
  color: var(--muted);
  -webkit-text-fill-color: var(--muted);
}
.sl {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.2;
}

.menu {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}
/* Telefon: ixcham 2 ustunli menyu */
@media (max-width: 639px) {
  .home {
    gap: 10px;
  }
  h1 {
    font-size: 21px;
    letter-spacing: -0.4px;
  }
  .hi {
    font-size: 13px;
  }
  .stats {
    gap: 6px;
  }
  .stat {
    padding: 8px 6px;
    align-items: center;
    text-align: center;
  }
  .sv {
    font-size: 17px;
  }
  .sv small {
    font-size: 11px;
  }
  .sl {
    font-size: 10.5px;
  }
  .menu {
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .tile {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding: 11px;
    border-radius: 14px;
  }
  .t-chesscom {
    grid-column: span 2;
    flex-direction: row;
    align-items: center;
  }
  .tile-ic {
    width: 38px;
    height: 38px;
    flex: 0 0 38px;
    border-radius: 11px;
  }
  .tile-txt b {
    font-size: 14px;
  }
  .tile-txt span,
  .tile-go {
    display: none;
  }
  .tile-badge {
    position: absolute;
    top: 10px;
    right: 10px;
    font-size: 11px;
    height: 20px;
  }
  .t-chesscom .tile-badge {
    position: static;
  }
  .rhead h2 {
    font-size: 15px;
  }
  .rrow {
    padding: 8px 10px;
    border-radius: 12px;
  }
}
@media (min-width: 640px) {
  .menu {
    grid-template-columns: 1fr 1fr;
  }
  .t-chesscom,
  .t-review {
    min-height: 120px;
  }
}
@media (min-width: 1100px) {
  .menu {
    grid-template-columns: repeat(3, 1fr);
  }
  .t-chesscom {
    grid-column: span 2;
  }
}
.tile {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  text-align: left;
  padding: 16px;
  background: var(--card-glass);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  box-shadow: var(--shadow);
  animation: fadeUp 0.55s var(--ease) both;
}
.tile:hover:not(:disabled) {
  background: var(--card);
  transform: translateY(-3px);
  box-shadow: var(--shadow-lg);
}
.tile:hover .tile-ic {
  transform: rotate(-8deg) scale(1.08);
}
.tile:hover .tile-go {
  transform: translateX(4px);
  color: var(--accent);
}
.tile-ic {
  width: 52px;
  height: 52px;
  flex: 0 0 52px;
  border-radius: 16px;
  display: grid;
  place-items: center;
  color: #fff;
  box-shadow: 0 10px 20px -8px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.35);
  transition: transform 0.35s var(--spring);
}
.tile-txt {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
  min-width: 0;
}
.tile-txt b {
  font-size: 16px;
}
.tile-txt span {
  font-size: 13px;
  color: var(--muted);
  line-height: 1.35;
}
.tile-badge {
  min-width: 26px;
  height: 22px;
  padding: 0 7px;
  border-radius: 99px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
  display: grid;
  place-items: center;
}
.t-tasks .tile-badge {
  background: linear-gradient(135deg, #ffb347, #f26b3a);
  color: #fff;
}
.tile-go {
  color: var(--muted);
  transition: transform 0.3s var(--spring), color 0.2s;
}

.recent {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.rhead h2 {
  font-size: 17px;
  margin: 0;
}
button.sm {
  padding: 5px 10px;
  font-size: 13px;
}
.rrow {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  background: var(--card-glass);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 10px 12px;
}
.rrow:hover:not(:disabled) {
  background: var(--card);
}
.rdot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #a3b2c0;
  flex: 0 0 10px;
}
.rdot.win {
  background: #31b545;
}
.rdot.loss {
  background: #e5484d;
}
.rmain {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}
.rmain span {
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.racc {
  font-weight: 700;
  font-size: 13px;
  color: var(--accent);
  background: var(--accent-soft);
  padding: 2px 8px;
  border-radius: 8px;
}
</style>
