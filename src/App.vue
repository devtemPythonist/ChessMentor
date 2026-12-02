<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import Icon from './components/Icon.vue'
import GameView from './components/GameView.vue'
import HomeView from './views/HomeView.vue'
import ChessComView from './views/ChessComView.vue'
import ReviewView from './views/ReviewView.vue'
import TasksView from './views/TasksView.vue'
import HistoryView from './views/HistoryView.vue'
import SettingsView from './views/SettingsView.vue'
import { store } from './services/store.js'
import { currentIndex } from './services/puzzles.js'
import { isNative } from './services/platform.js'

const NAV = [
  { key: 'home', label: 'Bosh sahifa', short: 'Asosiy', icon: 'home' },
  { key: 'chesscom', label: 'Chesscom', short: 'Chesscom', icon: 'globe' },
  { key: 'review', label: 'Keyingi yurish', short: 'Maslahat', icon: 'bulb' },
  { key: 'tasks', label: 'Mashqlar', short: 'Mashqlar', icon: 'target' },
  { key: 'history', label: 'Tarix', short: 'Tarix', icon: 'history' },
  { key: 'settings', label: 'Sozlamalar', short: 'Sozlama', icon: 'settings' },
]
const MOBILE_NAV = NAV.filter((n) => n.key !== 'settings')
const VIEWS = {
  home: HomeView,
  chesscom: ChessComView,
  review: ReviewView,
  tasks: TasksView,
  history: HistoryView,
  settings: SettingsView,
}

const section = ref('home')
const current = ref(null)

const levelBadge = computed(() => currentIndex.value + 1)
const title = computed(() => (current.value ? "O'yin tahlili" : NAV.find((n) => n.key === section.value).label))
const mobileIdx = computed(() => MOBILE_NAV.findIndex((n) => n.key === section.value))

function go(key) {
  current.value = null
  section.value = key
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
function openGame(g) {
  current.value = g
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
function closeGame() {
  current.value = null
}

// Telegram'ning "Orqaga" tugmasi
function tgBack() {
  return window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.BackButton
}
function syncBack() {
  const bb = tgBack()
  if (!bb) return
  if (current.value || section.value !== 'home') bb.show()
  else bb.hide()
}
onMounted(() => {
  const t = setInterval(() => {
    const bb = tgBack()
    if (!bb) return
    clearInterval(t)
    bb.onClick(() => (current.value ? closeGame() : go('home')))
    syncBack()
  }, 300)
  setTimeout(() => clearInterval(t), 10000)
})
watch([current, section], syncBack)

// Android: telefonning "Orqaga" tugmasi
function handleBack() {
  const ev = new CustomEvent('cm-back', { cancelable: true })
  window.dispatchEvent(ev)
  if (ev.defaultPrevented) return
  if (current.value) closeGame()
  else if (section.value !== 'home') go('home')
  else import('@capacitor/app').then(({ App }) => App.exitApp())
}
if (isNative) {
  import('@capacitor/app').then(({ App }) => App.addListener('backButton', handleBack))
}
</script>

<template>
  <div class="bg-scene" aria-hidden="true">
    <div class="blob b1"></div>
    <div class="blob b2"></div>
    <div class="blob b3"></div>
    <div class="grid"></div>
  </div>

  <div class="shell">
    <!-- Kompyuter: yon panel -->
    <aside class="side">
      <button class="logo" @click="go('home')" aria-label="Bosh sahifa">
        <span class="logo-mark"><span>♞</span></span>
        <span class="logo-txt">
          <b>ChessMentor</b>
          <small>shaxmat ustozingiz</small>
        </span>
      </button>
      <nav class="side-nav">
        <button
          v-for="n in NAV"
          :key="n.key"
          class="nav-item"
          :class="{ on: section === n.key && !current, parent: section === n.key && current }"
          @click="go(n.key)"
        >
          <Icon :name="n.icon" :size="20" />
          <span>{{ n.label }}</span>
          <span v-if="n.key === 'tasks'" class="nbadge lvl">{{ levelBadge }}</span>
        </button>
      </nav>
      <div class="side-foot muted">
        <span>Stockfish 19 · brauzerda</span>
      </div>
    </aside>

    <!-- Telefon: yuqori panel -->
    <header class="top">
      <button v-if="current || section !== 'home'" class="icon-btn" @click="current ? closeGame() : go('home')" aria-label="Orqaga">
        <Icon name="back" />
      </button>
      <span v-else class="logo-mark sm"><span>♞</span></span>
      <Transition name="fade" mode="out-in">
        <b :key="title" class="top-title">{{ title }}</b>
      </Transition>
      <button class="icon-btn" :class="{ on: section === 'settings' && !current }" @click="go('settings')" aria-label="Sozlamalar">
        <Icon name="settings" />
      </button>
    </header>

    <main class="content">
      <Transition name="page" mode="out-in">
        <GameView
          v-if="current"
          :key="'g' + current.id"
          :game="current"
          :depth="store.settings.depth"
          @back="closeGame"
        />
        <component v-else :is="VIEWS[section]" :key="section" @open="openGame" @go="go" />
      </Transition>
    </main>

    <!-- Telefon: pastki tab panel -->
    <nav class="tabbar">
      <span class="tab-pill" v-if="mobileIdx >= 0" :style="{ transform: `translateX(${mobileIdx * 100}%)` }"></span>
      <button
        v-for="n in MOBILE_NAV"
        :key="n.key"
        class="tab"
        :class="{ on: section === n.key }"
        @click="go(n.key)"
      >
        <span class="tab-ic">
          <Icon :name="n.icon" :size="20" />
          <span v-if="n.key === 'tasks'" class="nbadge dot lvl">{{ levelBadge }}</span>
        </span>
        <span class="tab-lb">{{ n.short }}</span>
      </button>
    </nav>
  </div>
</template>

<style scoped>
.shell {
  min-height: 100vh;
}

/* ---------- Logo ---------- */
.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  background: none;
  padding: 4px;
  border: none;
  text-align: left;
}
.logo:hover:not(:disabled) {
  background: none;
  transform: none;
}
.logo-mark {
  width: 42px;
  height: 42px;
  border-radius: 14px;
  background: var(--grad);
  display: grid;
  place-items: center;
  color: #fff;
  font-size: 25px;
  box-shadow: var(--glow);
  position: relative;
  overflow: hidden;
  flex: 0 0 auto;
}
.logo-mark.sm {
  width: 34px;
  height: 34px;
  border-radius: 11px;
  font-size: 20px;
}
.logo-mark span {
  animation: floaty 3.5s ease-in-out infinite;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
}
.logo-mark::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(120deg, transparent 35%, rgba(255, 255, 255, 0.5) 50%, transparent 65%);
  transform: translateX(-100%);
  animation: sheen 5s ease-in-out infinite;
}
@keyframes sheen {
  0%,
  70% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(100%);
  }
}
.logo-txt {
  display: flex;
  flex-direction: column;
  line-height: 1.1;
}
.logo-txt b {
  font-size: 17px;
  letter-spacing: -0.2px;
}
.logo-txt small {
  color: var(--muted);
  font-size: 12px;
}

/* ---------- Yon panel (≥900px) ---------- */
.side {
  display: none;
}
.nbadge {
  margin-left: auto;
  min-width: 22px;
  height: 20px;
  padding: 0 6px;
  border-radius: 99px;
  background: #e5484d;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  display: grid;
  place-items: center;
  animation: pop 0.4s var(--spring) both;
}

/* ---------- Yuqori panel (telefon) ---------- */
.top {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: calc(8px + env(safe-area-inset-top)) 12px 8px;
  background: var(--header);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  border-bottom: 1px solid var(--border);
}
.top-title {
  flex: 1;
  font-size: 17px;
  letter-spacing: -0.2px;
}
.icon-btn {
  width: 38px;
  height: 38px;
  padding: 0;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: var(--soft);
  color: var(--text);
}
.icon-btn.on {
  background: var(--grad);
  color: #fff;
}

.content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 14px 14px calc(96px + env(safe-area-inset-bottom));
}

/* ---------- Pastki tab panel ---------- */
.tabbar {
  position: fixed;
  z-index: 40;
  left: 10px;
  right: 10px;
  bottom: calc(10px + env(safe-area-inset-bottom));
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  padding: 5px;
  background: var(--header);
  backdrop-filter: blur(22px) saturate(180%);
  -webkit-backdrop-filter: blur(22px) saturate(180%);
  border: 1px solid var(--border);
  border-radius: 22px;
  box-shadow: var(--shadow-lg);
}
.tab-pill {
  position: absolute;
  top: 5px;
  bottom: 5px;
  left: 5px;
  width: calc((100% - 10px) / 5);
  border-radius: 17px;
  background: var(--accent-soft);
  transition: transform 0.45s var(--spring);
}
.tab {
  position: relative;
  z-index: 1;
  background: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 7px 2px 6px;
  border-radius: 17px;
  color: var(--muted);
}
.tab:hover:not(:disabled) {
  background: none;
  transform: none;
}
.tab.on {
  color: var(--accent);
}
.tab.on .tab-ic {
  animation: pop 0.45s var(--spring);
}
.tab-ic {
  position: relative;
}
.tab-lb {
  font-size: 10.5px;
  font-weight: 600;
}
.nbadge.lvl {
  background: linear-gradient(135deg, #ffb347, #f26b3a);
}
.nbadge.dot {
  position: absolute;
  top: -6px;
  right: -12px;
  min-width: 18px;
  height: 16px;
  font-size: 9.5px;
  padding: 0 4px;
  border: 2px solid var(--card);
  box-sizing: content-box;
}

/* ---------- Telefon: ixcham panel ---------- */
@media (max-width: 899px) {
  .top {
    gap: 8px;
    padding: calc(6px + env(safe-area-inset-top)) 10px 6px;
    background: var(--card);
  }
  .top-title {
    font-size: 16px;
  }
  .icon-btn {
    width: 34px;
    height: 34px;
    border-radius: 10px;
  }
  .logo-mark.sm {
    width: 30px;
    height: 30px;
    border-radius: 9px;
    font-size: 18px;
  }
  .content {
    padding: 10px 10px calc(70px + env(safe-area-inset-bottom));
  }
  .tabbar {
    left: 0;
    right: 0;
    bottom: 0;
    padding: 4px 6px calc(4px + env(safe-area-inset-bottom));
    border-radius: 0;
    border-width: 1px 0 0;
    background: var(--card);
    box-shadow: 0 -6px 20px -12px rgba(0, 0, 0, 0.35);
  }
  .tab-pill {
    top: 4px;
    bottom: calc(4px + env(safe-area-inset-bottom));
    left: 6px;
    width: calc((100% - 12px) / 5);
    border-radius: 12px;
  }
  .tab {
    padding: 5px 2px 4px;
    border-radius: 12px;
  }
  .tab-lb {
    font-size: 10px;
  }
}

@media (min-width: 900px) {
  .shell {
    display: grid;
    grid-template-columns: 250px 1fr;
  }
  .top,
  .tabbar {
    display: none;
  }
  .side {
    position: sticky;
    top: 0;
    height: 100vh;
    display: flex;
    flex-direction: column;
    gap: 22px;
    padding: 18px 14px;
    background: var(--header);
    backdrop-filter: blur(20px) saturate(180%);
    -webkit-backdrop-filter: blur(20px) saturate(180%);
    border-right: 1px solid var(--border);
  }
  .side-nav {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .nav-item {
    display: flex;
    align-items: center;
    gap: 12px;
    background: none;
    padding: 11px 12px;
    border-radius: 13px;
    color: var(--muted);
    font-weight: 600;
    text-align: left;
  }
  .nav-item:hover:not(:disabled) {
    background: var(--soft);
    color: var(--text);
    transform: translateX(3px);
  }
  .nav-item.on,
  .nav-item.on:hover:not(:disabled) {
    background: var(--grad);
    color: #fff;
    box-shadow: var(--glow);
  }
  .nav-item.parent {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .nav-item.on .nbadge {
    background: #fff;
    color: var(--accent-2);
  }
  .side-foot {
    margin-top: auto;
    font-size: 12px;
    padding: 0 8px;
  }
  .content {
    width: 100%;
    padding: 24px 28px 40px;
  }
}
</style>
