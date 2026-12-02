<script>
import { reactive } from 'vue'
// Bo'limlar orasida o'tganda ro'yxat yo'qolmasligi uchun modul darajasidagi holat
const state = reactive({
  archives: [],
  archive: '',
  games: [],
  loadedFor: '',
  profile: null,
  loading: false,
  monthLoading: false,
  error: '',
})
</script>

<script setup>
import { computed, ref } from 'vue'
import Icon from '../components/Icon.vue'
import GameList from '../components/GameList.vue'
import MonthPicker from '../components/MonthPicker.vue'
import { store, rememberUser } from '../services/store.js'
import { fetchArchives, fetchMonth, fetchProfile, archiveParts } from '../services/chesscom.js'

const emit = defineEmits(['open', 'go'])
const avatarOk = ref(true)

const RATINGS = [
  { key: 'rapid', label: 'Rapid', icon: '⏱', grad: 'linear-gradient(135deg, #7ed957, #2f9a44)' },
  { key: 'blitz', label: 'Blits', icon: '⚡', grad: 'linear-gradient(135deg, #ffd24a, #f29a1d)' },
  { key: 'bullet', label: 'Bullet', icon: '🚀', grad: 'linear-gradient(135deg, #ff8a8a, #e0405a)' },
  { key: 'daily', label: 'Kunlik', icon: '☀️', grad: 'linear-gradient(135deg, #6fd1ff, #2a8fe0)' },
]

async function loadUser(name) {
  if (typeof name === 'string') store.settings.username = name
  const u = store.settings.username.trim()
  if (!u) {
    state.error = 'Chesscom nikingizni kiriting.'
    return
  }
  state.error = ''
  state.loading = true
  state.games = []
  state.archives = []
  state.profile = null
  avatarOk.value = true
  try {
    const [list, profile] = await Promise.all([fetchArchives(u), fetchProfile(u)])
    state.profile = profile
    state.loadedFor = u
    rememberUser(profile?.username || u)
    if (!list.length) {
      state.error = "Bu foydalanuvchida hali o'yinlar yo'q."
      return
    }
    state.archives = list
    state.archive = list[0]
    await loadMonth()
  } catch (e) {
    state.error = e.message || String(e)
  } finally {
    state.loading = false
  }
}

async function pickMonth(url) {
  if (url === state.archive || state.monthLoading) return
  state.archive = url
  await loadMonth()
}
async function loadMonth() {
  if (!state.archive) return
  state.error = ''
  state.monthLoading = true
  try {
    state.games = await fetchMonth(state.archive, state.loadedFor)
    if (!state.games.length) state.error = "Bu oyda oddiy shaxmat o'yinlari topilmadi."
  } catch (e) {
    state.error = e.message || String(e)
  } finally {
    state.monthLoading = false
  }
}

const months = computed(() => state.archives.map((u) => ({ u, ...archiveParts(u) })))
const ratings = computed(() => RATINGS.map((r) => ({ ...r, data: state.profile?.ratings?.[r.key] })).filter((r) => r.data))
const initial = computed(() => (state.profile?.username || state.loadedFor || '?').slice(0, 1).toUpperCase())

function wl(d) {
  const n = d.win + d.loss + d.draw
  return n ? { w: (d.win / n) * 100, d: (d.draw / n) * 100, l: (d.loss / n) * 100 } : null
}
</script>

<template>
  <div class="view">
    <!-- Rangli kirish kartasi -->
    <section class="hero-card fade-up">
      <div class="pattern" aria-hidden="true"></div>
      <span class="big-knight" aria-hidden="true">♞</span>
      <div class="hc-head">
        <span class="hc-logo"><Icon name="globe" :size="24" stroke="2.2" /></span>
        <div>
          <h1>Chesscom</h1>
          <p>Nikingizni kiriting — profilingiz, reytinglaringiz va o'yinlaringiz yuklanadi.</p>
        </div>
      </div>
      <form class="hc-form" @submit.prevent="loadUser()">
        <div class="hc-field">
          <Icon name="user" :size="19" />
          <input
            v-model="store.settings.username"
            placeholder="Chesscom nikingiz"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
          />
        </div>
        <button class="hc-btn" type="submit" :disabled="state.loading">
          <span v-if="state.loading" class="spinner dark"></span>
          <template v-else>Yuklash <Icon name="chevron" :size="18" stroke="2.6" /></template>
        </button>
      </form>
      <div v-if="store.recentUsers.length" class="recent">
        <span class="rl">Oxirgilar:</span>
        <button
          v-for="u in store.recentUsers"
          :key="u"
          type="button"
          class="ru"
          :class="{ on: u.toLowerCase() === state.loadedFor.toLowerCase() }"
          @click="loadUser(u)"
        >
          @{{ u }}
        </button>
      </div>
    </section>

    <p v-if="state.error" class="error">{{ state.error }}</p>

    <!-- Profil + reytinglar -->
    <Transition name="fade">
      <section v-if="state.profile" class="profile card">
        <div class="pf-top">
          <img
            v-if="state.profile.avatar && avatarOk"
            :src="state.profile.avatar"
            alt=""
            class="pf-ava"
            referrerpolicy="no-referrer"
            @error="avatarOk = false"
          />
          <span v-else class="pf-ava ph">{{ initial }}</span>
          <div class="pf-name">
            <b>
              <span v-if="state.profile.title" class="ttl">{{ state.profile.title }}</span>
              {{ state.profile.username }}
            </b>
            <span class="muted">
              {{ state.profile.name || '' }}
              <template v-if="state.profile.country"> · {{ state.profile.country }}</template>
              <template v-if="state.profile.puzzles"> · 🧩 {{ state.profile.puzzles }}</template>
            </span>
          </div>
          <a :href="state.profile.url" target="_blank" rel="noopener" class="pf-link" title="Chesscom'da ochish">↗</a>
        </div>
        <div v-if="ratings.length" class="rates">
          <div v-for="(r, i) in ratings" :key="r.key" class="rate" :style="{ background: r.grad, animationDelay: i * 0.07 + 's' }">
            <span class="r-top"><span>{{ r.icon }}</span>{{ r.label }}</span>
            <b class="r-val">{{ r.data.rating }}</b>
            <span v-if="r.data.best" class="r-best">eng yuqori {{ r.data.best }}</span>
            <span v-if="wl(r.data)" class="r-bar">
              <i :style="{ width: wl(r.data).w + '%' }" class="w"></i>
              <i :style="{ width: wl(r.data).d + '%' }" class="d"></i>
              <i :style="{ width: wl(r.data).l + '%' }" class="l"></i>
            </span>
          </div>
        </div>
      </section>
    </Transition>

    <!-- Oy tanlash (autocomplete) -->
    <section v-if="months.length" class="months-wrap fade-up">
      <MonthPicker :model-value="state.archive" :options="months" :disabled="state.loading" @update:model-value="pickMonth" />
    </section>

    <section v-if="(state.loading || state.monthLoading) && !state.games.length" class="skel-list">
      <div v-for="i in 5" :key="i" class="skel" :style="{ animationDelay: i * 0.08 + 's' }"></div>
    </section>

    <section v-else-if="state.games.length" class="games" :class="{ dim: state.monthLoading }">
      <GameList :games="state.games" @open="emit('open', $event)" />
    </section>

    <section v-else-if="!state.loadedFor && !state.loading" class="empty fade-up" style="animation-delay: 0.1s">
      <p class="muted">Yurishlaringiz matn ko'rinishida bo'lsa — ularni «Keyingi yurish» bo'limiga joylang.</p>
      <button class="ghost" @click="emit('go', 'review')">Keyingi yurish bo'limiga →</button>
    </section>
  </div>
</template>

<style scoped>
/* ---------- Rangli kirish kartasi ---------- */
.hero-card {
  position: relative;
  overflow: hidden;
  border-radius: var(--r-lg);
  padding: 20px;
  color: #fff;
  background: linear-gradient(135deg, #8fd35f 0%, #5fae46 45%, #2f7d3a 100%);
  box-shadow: 0 22px 50px -20px rgba(47, 125, 58, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.3);
  display: flex;
  flex-direction: column;
  gap: 14px;
  isolation: isolate;
}
.pattern {
  position: absolute;
  inset: 0;
  z-index: -1;
  background: repeating-conic-gradient(rgba(255, 255, 255, 0.09) 0 25%, transparent 0 50%) 0 0 / 44px 44px;
  mask-image: linear-gradient(115deg, transparent 20%, #000 75%);
  -webkit-mask-image: linear-gradient(115deg, transparent 20%, #000 75%);
  animation: pan 30s linear infinite;
}
@keyframes pan {
  to {
    background-position: 88px 44px;
  }
}
.big-knight {
  position: absolute;
  right: -10px;
  bottom: -38px;
  font-size: 170px;
  line-height: 1;
  color: rgba(255, 255, 255, 0.14);
  z-index: -1;
  animation: floaty 6s ease-in-out infinite;
  pointer-events: none;
}
.hc-head {
  display: flex;
  align-items: center;
  gap: 14px;
}
.hc-logo {
  width: 52px;
  height: 52px;
  flex: 0 0 52px;
  border-radius: 16px;
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.22);
  border: 1px solid rgba(255, 255, 255, 0.35);
  backdrop-filter: blur(6px);
}
.hc-head h1 {
  margin: 0;
  font-size: 28px;
  letter-spacing: -0.6px;
  font-weight: 800;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
}
.hc-head p {
  margin: 2px 0 0;
  font-size: 14px;
  opacity: 0.92;
  line-height: 1.4;
}
.hc-form {
  display: flex;
  gap: 8px;
  padding: 6px;
  background: rgba(255, 255, 255, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 18px;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.hc-field {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  background: #fff;
  border-radius: 13px;
  color: #3e8f3e;
  box-shadow: 0 4px 12px -6px rgba(0, 0, 0, 0.25);
}
.hc-field input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  height: 46px;
  padding: 0;
  font-size: 16px;
  color: #1c2a1c;
  box-shadow: none;
}
.hc-field input::placeholder {
  color: #8aa08a;
}
.hc-field input:focus {
  box-shadow: none;
  background: transparent;
}
.hc-field:focus-within {
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.6);
}
.hc-btn {
  height: 46px;
  min-width: 112px;
  padding: 0 16px;
  border-radius: 13px;
  background: #1f5f2a;
  color: #fff;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  box-shadow: 0 8px 18px -8px rgba(0, 0, 0, 0.5);
}
.hc-btn:hover:not(:disabled) {
  background: #174d21;
  transform: translateY(-1px);
}
.hc-btn:disabled {
  opacity: 0.85;
}
.spinner.dark {
  border-color: rgba(255, 255, 255, 0.35);
  border-top-color: #fff;
}
.recent {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.rl {
  font-size: 12px;
  opacity: 0.85;
  font-weight: 600;
}
.ru {
  padding: 4px 10px;
  font-size: 13px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.3);
}
.ru:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.3);
}
.ru.on {
  background: #fff;
  color: #2f7d3a;
  font-weight: 700;
}

/* ---------- Profil ---------- */
.profile {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.pf-top {
  display: flex;
  align-items: center;
  gap: 12px;
}
.pf-ava {
  width: 54px;
  height: 54px;
  border-radius: 16px;
  object-fit: cover;
  flex: 0 0 54px;
  box-shadow: var(--shadow-sm);
  animation: pop 0.5s var(--spring) both;
}
.pf-ava.ph {
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, #8fd35f, #2f7d3a);
  color: #fff;
  font-size: 24px;
  font-weight: 800;
}
.pf-name {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.pf-name b {
  font-size: 18px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.pf-name span {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ttl {
  background: #c22e2e;
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  padding: 2px 5px;
  border-radius: 5px;
}
.pf-link {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: rgba(95, 174, 70, 0.15);
  color: #3e8f3e;
  font-weight: 800;
  text-decoration: none;
}
.rates {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 8px;
}
.rate {
  position: relative;
  overflow: hidden;
  border-radius: 16px;
  padding: 11px 12px 12px;
  color: #fff;
  display: flex;
  flex-direction: column;
  gap: 1px;
  box-shadow: 0 10px 22px -12px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.3);
  animation: fadeUp 0.5s var(--ease) both;
}
.rate::after {
  content: '';
  position: absolute;
  right: -20px;
  top: -20px;
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.15);
}
.r-top {
  font-size: 12px;
  font-weight: 700;
  display: flex;
  gap: 5px;
  opacity: 0.95;
}
.r-val {
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.5px;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
}
.r-best {
  font-size: 11px;
  opacity: 0.85;
}
.r-bar {
  display: flex;
  height: 5px;
  border-radius: 99px;
  overflow: hidden;
  margin-top: 6px;
  background: rgba(0, 0, 0, 0.15);
}
.r-bar i {
  display: block;
  height: 100%;
}
.r-bar .w {
  background: #fff;
}
.r-bar .d {
  background: rgba(255, 255, 255, 0.55);
}
.r-bar .l {
  background: rgba(0, 0, 0, 0.25);
}

/* ---------- Oylar ---------- */
.months-wrap {
  position: relative;
  z-index: 5;
}
.games {
  transition: opacity 0.25s;
}
.games.dim {
  opacity: 0.45;
  pointer-events: none;
}
/* ---------- Telefon: ixcham ---------- */
@media (max-width: 899px) {
  .view {
    gap: 10px;
  }
  .hero-card {
    padding: 10px;
    gap: 8px;
    border-radius: 16px;
  }
  .hc-head,
  .big-knight {
    display: none;
  }
  .hc-form {
    padding: 4px;
    gap: 6px;
    border-radius: 14px;
  }
  .hc-field {
    padding: 0 10px;
    border-radius: 11px;
  }
  .hc-field input {
    height: 40px;
    font-size: 15px;
  }
  .hc-btn {
    height: 40px;
    min-width: 0;
    padding: 0 14px;
    border-radius: 11px;
    font-size: 14px;
  }
  .rl {
    display: none;
  }
  .recent {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .ru {
    padding: 3px 9px;
    font-size: 12px;
    flex: 0 0 auto;
  }
  .profile {
    gap: 10px;
    padding: 10px;
  }
  .pf-top {
    gap: 10px;
  }
  .pf-ava {
    width: 40px;
    height: 40px;
    flex-basis: 40px;
    border-radius: 12px;
  }
  .pf-ava.ph {
    font-size: 18px;
  }
  .pf-name b {
    font-size: 15px;
  }
  .pf-name span {
    font-size: 12px;
  }
  .pf-link {
    width: 32px;
    height: 32px;
    border-radius: 10px;
  }
  .rates {
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }
  .rate {
    padding: 6px 4px 7px;
    border-radius: 11px;
    align-items: center;
    text-align: center;
  }
  .rate::after,
  .r-best,
  .r-bar {
    display: none;
  }
  .r-top {
    font-size: 10.5px;
    gap: 3px;
  }
  .r-val {
    font-size: 18px;
  }
}
</style>
