<script setup>
import { computed, ref } from 'vue'
import Icon from '../components/Icon.vue'
import { store, clearHistory } from '../services/store.js'

const emit = defineEmits(['open', 'go'])
const confirmClear = ref(false)

const groups = computed(() => {
  const out = []
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  for (const h of store.history) {
    let label
    if (h.analyzedAt >= today) label = 'Bugun'
    else if (h.analyzedAt >= today - 86400000) label = 'Kecha'
    else if (h.analyzedAt >= today - 7 * 86400000) label = 'Shu hafta'
    else label = 'Avvalroq'
    let g = out.find((x) => x.label === label)
    if (!g) out.push((g = { label, items: [] }))
    g.items.push(h)
  }
  return out
})

function vsName(g) {
  if (!g.myColor) return `${g.white.name} — ${g.black.name}`
  return 'vs ' + (g.myColor === 'w' ? g.black.name : g.white.name)
}
function myAcc(h) {
  const c = h.game.myColor
  return c && h.acc[c] != null ? h.acc[c] : null
}
function accTone(v) {
  if (v == null) return ''
  if (v >= 85) return 'a1'
  if (v >= 70) return 'a2'
  if (v >= 55) return 'a3'
  return 'a4'
}
function when(t) {
  const d = new Date(t)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
}
function doClear() {
  clearHistory()
  confirmClear.value = false
}
</script>

<template>
  <div class="view">
    <div class="page-head fade-up">
      <span class="ph-ic" style="background: linear-gradient(135deg, #a78bfa, #6d5ae6)"><Icon name="history" /></span>
      <div>
        <h1>Tarix</h1>
        <p class="muted">Tahlil qilingan o'yinlaringiz shu qurilmada saqlanadi.</p>
      </div>
    </div>

    <section v-if="!store.history.length" class="empty card fade-up">
      <div class="empty-ic">🕘</div>
      <b>Tarix bo'sh</b>
      <p class="muted">O'yinni tahlil qilganingizdan keyin u shu yerda paydo bo'ladi.</p>
      <div class="empty-btns">
        <button class="primary" @click="emit('go', 'chesscom')">Chesscom o'yinlari</button>
        <button @click="emit('go', 'review')">Yurishlarni joylash</button>
      </div>
    </section>

    <template v-else>
      <section v-for="(g, gi) in groups" :key="g.label" class="grp fade-up" :style="{ animationDelay: gi * 0.06 + 's' }">
        <h2>{{ g.label }}</h2>
        <button v-for="h in g.items" :key="h.id" class="hrow" @click="emit('open', h.game)">
          <span class="acc" :class="accTone(myAcc(h))">
            <b>{{ myAcc(h) == null ? '—' : myAcc(h).toFixed(0) }}</b>
            <small>aniqlik</small>
          </span>
          <span class="main">
            <b>{{ vsName(h.game) }}</b>
            <span class="muted op">{{ h.game.opening || "Debyut nomi yo'q" }}</span>
            <span class="meta">
              <span class="res" :class="h.game.outcome">{{
                { win: "G'alaba", loss: "Mag'lubiyat", draw: 'Durang' }[h.game.outcome] || 'Natija yo\'q'
              }}</span>
              <span v-if="h.bad" class="bad">{{ h.bad }} ta xato</span>
              <span class="muted">{{ when(h.analyzedAt) }}</span>
            </span>
          </span>
          <Icon name="chevron" :size="18" class="muted" />
        </button>
      </section>

      <div class="clear">
        <button v-if="!confirmClear" class="ghost danger" @click="confirmClear = true">
          <Icon name="trash" :size="16" /> Tarixni tozalash
        </button>
        <div v-else class="confirm">
          <span>Barcha tarix o'chirilsinmi? Mashqlar saqlanib qoladi.</span>
          <button class="danger-btn" @click="doClear">Ha, o'chirish</button>
          <button @click="confirmClear = false">Bekor qilish</button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.grp {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.grp h2 {
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  color: var(--muted);
  margin: 6px 4px 0;
}
.hrow {
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
  background: var(--card-glass);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid var(--border);
  border-radius: var(--r);
  padding: 10px 12px;
  box-shadow: var(--shadow-sm);
}
.hrow:hover:not(:disabled) {
  background: var(--card);
  transform: translateY(-2px);
  box-shadow: var(--shadow);
}
.acc {
  width: 54px;
  height: 54px;
  flex: 0 0 54px;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: var(--soft);
  color: var(--muted);
}
.acc b {
  font-size: 19px;
  line-height: 1;
}
.acc small {
  font-size: 9px;
  font-weight: 600;
  opacity: 0.9;
}
.acc.a1 {
  background: linear-gradient(135deg, #4cc6ff, #1b8fd1);
  color: #fff;
}
.acc.a2 {
  background: linear-gradient(135deg, #5ad08a, #2a9d5c);
  color: #fff;
}
.acc.a3 {
  background: linear-gradient(135deg, #ffc94a, #e6a118);
  color: #fff;
}
.acc.a4 {
  background: linear-gradient(135deg, #ff8a7a, #e5484d);
  color: #fff;
}
.main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
}
.op {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.meta {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 12px;
  flex-wrap: wrap;
}
.res {
  font-weight: 700;
  padding: 1px 7px;
  border-radius: 99px;
  background: var(--soft);
  color: var(--muted);
}
.res.win {
  color: #1f9a35;
  background: rgba(49, 181, 69, 0.14);
}
.res.loss {
  color: #d63c3c;
  background: rgba(229, 72, 77, 0.13);
}
.bad {
  color: #e8822a;
  font-weight: 600;
}
.clear {
  display: flex;
  justify-content: center;
  margin-top: 8px;
}
.danger {
  color: var(--danger);
  display: flex;
  align-items: center;
  gap: 6px;
}
.confirm {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  font-size: 14px;
  animation: fadeUp 0.3s var(--ease);
}
.danger-btn {
  background: var(--danger);
  color: #fff;
}
.empty-btns {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}
</style>
