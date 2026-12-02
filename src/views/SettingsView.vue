<script setup>
import { ref, computed } from 'vue'
import Icon from '../components/Icon.vue'
import { store, clearHistory } from '../services/store.js'
import { resetProgress, levelsDone, totalStars } from '../services/puzzles.js'

const DEPTHS = [
  { v: 10, label: 'Tez', desc: 'Bir necha soniya, taxminiy baho', icon: 'bolt' },
  { v: 14, label: 'Standart', desc: 'Tezlik va aniqlik muvozanati', icon: 'target' },
  { v: 18, label: 'Chuqur', desc: 'Sekinroq, eng aniq tahlil', icon: 'sparkle' },
]
const dIdx = computed(() => DEPTHS.findIndex((d) => d.v === store.settings.depth))
const confirm = ref(null) // 'history' | 'tasks'

function doClear() {
  if (confirm.value === 'history') clearHistory()
  if (confirm.value === 'tasks') resetProgress()
  confirm.value = null
}
const inTelegram = computed(() => document.documentElement.classList.contains('tg'))
</script>

<template>
  <div class="view">
    <div class="page-head fade-up">
      <span class="ph-ic" style="background: linear-gradient(135deg, #9fb3c8, #5f7a94)"><Icon name="settings" /></span>
      <div>
        <h1>Sozlamalar</h1>
        <p class="muted">Tahlil sifati, nikingiz va saqlangan ma'lumotlar.</p>
      </div>
    </div>

    <section class="card group fade-up" style="animation-delay: 0.05s">
      <h2>Tahlil chuqurligi</h2>
      <div class="depths">
        <span class="d-pill" :style="{ transform: `translateX(${dIdx * 100}%)` }"></span>
        <button
          v-for="d in DEPTHS"
          :key="d.v"
          class="depth"
          :class="{ on: store.settings.depth === d.v }"
          @click="store.settings.depth = d.v"
        >
          <Icon :name="d.icon" :size="20" />
          <b>{{ d.label }}</b>
          <small>{{ d.desc }}</small>
          <span class="dv">chuqurlik {{ d.v }}</span>
        </button>
      </div>
    </section>

    <section class="card group fade-up" style="animation-delay: 0.1s">
      <h2>Chesscom nikingiz</h2>
      <div class="field">
        <span class="field-ic"><Icon name="user" :size="18" /></span>
        <input v-model="store.settings.username" placeholder="masalan: hikaru" autocomplete="off" autocapitalize="off" spellcheck="false" />
      </div>
      <p class="muted small hint">O'yinlarda qaysi tomonda o'ynaganingizni va mashqlarni aniqlash uchun ishlatiladi.</p>
    </section>

    <section class="card group fade-up" style="animation-delay: 0.15s">
      <h2>Ma'lumotlar</h2>
      <div class="row">
        <span><b>Tahlil tarixi</b><small class="muted">{{ store.history.length }} ta o'yin</small></span>
        <button class="ghost danger" :disabled="!store.history.length" @click="confirm = 'history'">Tozalash</button>
      </div>
      <div class="row">
        <span><b>Mashqlar progressi</b><small class="muted">{{ levelsDone }} daraja · ★ {{ totalStars }}</small></span>
        <button class="ghost danger" :disabled="!levelsDone" @click="confirm = 'tasks'">Tozalash</button>
      </div>
      <Transition name="fade">
        <div v-if="confirm" class="confirm">
          <span>{{ confirm === 'history' ? 'Butun tarix' : 'Mashqlar xaritasidagi barcha yulduz va darajalar' }} o'chirilsinmi? Buni qaytarib bo'lmaydi.</span>
          <div>
            <button class="danger-btn" @click="doClear">Ha, o'chirish</button>
            <button @click="confirm = null">Bekor qilish</button>
          </div>
        </div>
      </Transition>
      <p class="muted small hint">Hamma ma'lumotlar faqat shu qurilmada saqlanadi.</p>
    </section>

    <section class="card group about fade-up" style="animation-delay: 0.2s">
      <h2>Ilova haqida</h2>
      <p><b>ChessMentor</b> — shaxmat ustozingiz. Stockfish 19 brauzeringizda ishlaydi, server kerak emas.</p>
      <p v-if="inTelegram" class="muted small">Telegram Mini App rejimida ishlayapti.</p>
      <ul class="lic muted small">
        <li>Stockfish.js — GPL-3.0</li>
        <li>cm-chessboard — MIT</li>
        <li>chess.js — BSD-2</li>
        <li>Topishmoqlar — Lichess ochiq bazasi (CC0)</li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.group {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
}
.group h2 {
  font-size: 15px;
  margin: 0;
}
.depths {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  background: var(--soft);
  border-radius: 16px;
  padding: 4px;
}
.d-pill {
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  width: calc((100% - 8px) / 3);
  border-radius: 13px;
  background: var(--grad);
  box-shadow: var(--glow);
  transition: transform 0.45s var(--spring);
}
.depth {
  position: relative;
  z-index: 1;
  background: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 12px 6px;
  border-radius: 13px;
  color: var(--muted);
  text-align: center;
}
.depth:hover:not(:disabled) {
  background: none;
  transform: none;
  color: var(--text);
}
.depth.on {
  color: #fff;
}
.depth b {
  font-size: 15px;
}
.depth small {
  font-size: 11px;
  line-height: 1.25;
  opacity: 0.9;
}
.dv {
  font-size: 10px;
  opacity: 0.75;
  margin-top: 2px;
}
@media (max-width: 420px) {
  .depth small {
    display: none;
  }
}
.field {
  position: relative;
}
.field input {
  width: 100%;
  padding-left: 38px;
  height: 46px;
  font-size: 16px;
}
.field-ic {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--accent);
}
.small {
  font-size: 12px;
  margin: 0;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid var(--border);
}
.row span {
  display: flex;
  flex-direction: column;
}
.danger {
  color: var(--danger);
}
.confirm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: color-mix(in srgb, var(--danger) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--danger) 25%, transparent);
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 14px;
}
.confirm div {
  display: flex;
  gap: 8px;
}
.danger-btn {
  background: var(--danger);
  color: #fff;
}
.about p {
  margin: 0;
  line-height: 1.5;
}
.lic {
  margin: 0;
  padding-left: 18px;
}
/* Telefon: ixcham */
@media (max-width: 899px) {
  .group {
    padding: 11px 12px;
    gap: 8px;
  }
  .group h2 {
    font-size: 14px;
  }
  .depth {
    padding: 8px 4px;
  }
  .depth b {
    font-size: 13.5px;
  }
  .field input {
    font-size: 15px;
  }
  .hint {
    display: none;
  }
  .row {
    padding: 5px 0;
  }
}
</style>
