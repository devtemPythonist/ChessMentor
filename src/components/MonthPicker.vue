<script setup>
// Oy tanlash: yozib qidiriladigan (autocomplete) maydon
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  options: { type: Array, default: () => [] }, // [{ u, month, year }] — yangisi birinchi
  modelValue: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

const MONTH_NO = {
  Yanvar: 1, Fevral: 2, Mart: 3, Aprel: 4, May: 5, Iyun: 6,
  Iyul: 7, Avgust: 8, Sentabr: 9, Oktabr: 10, Noyabr: 11, Dekabr: 12,
}

const root = ref(null)
const inputEl = ref(null)
const listEl = ref(null)
const open = ref(false)
const query = ref('')
const active = ref(0)

const selected = computed(() => props.options.find((o) => o.u === props.modelValue) || null)
const label = (o) => (o ? `${o.month} ${o.year}` : '')

function norm(s) {
  return s.toLowerCase().replace(/[ʻʼ'`’]/g, "'").trim()
}
const filtered = computed(() => {
  const q = norm(query.value)
  if (!q) return props.options
  const parts = q.split(/[\s.\/-]+/).filter(Boolean)
  return props.options.filter((o) => {
    const no = String(MONTH_NO[o.month] || '')
    const hay = [norm(o.month), o.year, no, no.padStart(2, '0')]
    return parts.every((p) => hay.some((h) => h.startsWith(p) || (p.length >= 3 && h.includes(p))))
  })
})
// Yil bo'yicha guruhlash
const groups = computed(() => {
  const out = []
  filtered.value.forEach((o, i) => {
    let g = out.find((x) => x.year === o.year)
    if (!g) out.push((g = { year: o.year, items: [] }))
    g.items.push({ ...o, i })
  })
  return out
})

function openList() {
  if (props.disabled) return
  open.value = true
  query.value = ''
  const idx = filtered.value.findIndex((o) => o.u === props.modelValue)
  active.value = idx >= 0 ? idx : 0
  scrollActive()
}
function close() {
  open.value = false
  query.value = ''
}
function pick(o) {
  if (!o) return
  emit('update:modelValue', o.u)
  close()
  inputEl.value?.blur()
}
function onKey(e) {
  if (!open.value && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
    openList()
    e.preventDefault()
    return
  }
  if (e.key === 'ArrowDown') {
    active.value = Math.min(filtered.value.length - 1, active.value + 1)
    scrollActive()
    e.preventDefault()
  } else if (e.key === 'ArrowUp') {
    active.value = Math.max(0, active.value - 1)
    scrollActive()
    e.preventDefault()
  } else if (e.key === 'Enter') {
    pick(filtered.value[active.value])
    e.preventDefault()
  } else if (e.key === 'Tab') {
    close()
  } else if (e.key === 'Escape') {
    close()
    inputEl.value?.blur()
  }
}
async function scrollActive() {
  await nextTick()
  listEl.value?.querySelector('.opt.active')?.scrollIntoView({ block: 'nearest' })
}
watch(query, () => {
  active.value = 0
  if (query.value && !open.value) open.value = true
})

// Oldingi / keyingi oy
const idx = computed(() => props.options.findIndex((o) => o.u === props.modelValue))
function step(d) {
  const o = props.options[idx.value + d]
  if (o) emit('update:modelValue', o.u)
}

function onDoc(e) {
  if (root.value && !root.value.contains(e.target)) close()
}
onMounted(() => document.addEventListener('pointerdown', onDoc))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDoc))
</script>

<template>
  <div ref="root" class="mp" :class="{ open, disabled }">
    <button class="nav" title="Eskiroq oy" :disabled="disabled || idx >= options.length - 1" @click="step(1)">‹</button>
    <div class="field" @click="inputEl && inputEl.focus()">
      <span class="ic">📅</span>
      <input
        ref="inputEl"
        :value="open ? query : label(selected)"
        :placeholder="open ? label(selected) || 'Oy yoki yil yozing…' : 'Oy tanlang'"
        :disabled="disabled"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="open"
        autocomplete="off"
        spellcheck="false"
        @focus="openList"
        @input="query = $event.target.value"
        @keydown="onKey"
      />
      <span class="count muted">{{ options.length }} oy</span>
      <span class="chev">▾</span>
    </div>
    <button class="nav" title="Yangiroq oy" :disabled="disabled || idx <= 0" @click="step(-1)">›</button>

    <Transition name="drop">
      <div v-if="open" ref="listEl" class="list" role="listbox">
        <p v-if="!filtered.length" class="none muted">«{{ query }}» bo'yicha oy topilmadi</p>
        <div v-for="g in groups" :key="g.year" class="grp">
          <span class="yr">{{ g.year }}</span>
          <div class="opts">
            <button
              v-for="o in g.items"
              :key="o.u"
              class="opt"
              :class="{ active: o.i === active, sel: o.u === modelValue }"
              role="option"
              :aria-selected="o.u === modelValue"
              @pointerenter="active = o.i"
              @click="pick(o)"
            >
              {{ o.month }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.mp {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
}
.nav {
  width: 40px;
  height: 46px;
  padding: 0;
  font-size: 20px;
  font-weight: 700;
  border-radius: 13px;
  background: var(--card-glass);
  border: 1px solid var(--border);
}
.field {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 46px;
  padding: 0 12px;
  border-radius: 13px;
  background: var(--card-glass);
  border: 1.5px solid var(--border);
  cursor: text;
  transition: border-color 0.2s, box-shadow 0.25s var(--ease);
}
.mp.open .field {
  border-color: #3ea34a;
  box-shadow: 0 0 0 4px rgba(62, 163, 74, 0.15);
  background: var(--card);
}
.field input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  padding: 0;
  font-size: 15px;
  font-weight: 700;
  box-shadow: none;
}
.field input:focus {
  box-shadow: none;
  background: transparent;
}
.field input::placeholder {
  font-weight: 500;
}
.count {
  font-size: 12px;
  white-space: nowrap;
}
.chev {
  color: var(--muted);
  transition: transform 0.3s var(--spring);
}
.mp.open .chev {
  transform: rotate(180deg);
}
.list {
  position: absolute;
  z-index: 25;
  top: calc(100% + 6px);
  left: 46px;
  right: 46px;
  max-height: 320px;
  overflow-y: auto;
  padding: 8px;
  border-radius: 16px;
  background: var(--card);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
@media (max-width: 520px) {
  .list {
    left: 0;
    right: 0;
  }
  .nav,
  .field {
    height: 40px;
    border-radius: 11px;
  }
  .nav {
    width: 36px;
  }
  .field input {
    font-size: 14px;
  }
  .opts {
    grid-template-columns: repeat(4, 1fr);
  }
  .opt {
    padding: 7px 2px;
    font-size: 12.5px;
  }
}
.drop-enter-active,
.drop-leave-active {
  transition: opacity 0.2s, transform 0.25s var(--spring);
  transform-origin: top center;
}
.drop-enter-from,
.drop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.97);
}
.grp {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.yr {
  font-size: 12px;
  font-weight: 800;
  color: var(--muted);
  padding: 2px 6px;
  letter-spacing: 0.5px;
}
.opts {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
  gap: 4px;
}
.opt {
  padding: 8px 6px;
  font-size: 13.5px;
  border-radius: 10px;
  background: var(--soft);
}
.opt:hover:not(:disabled) {
  transform: none;
}
.opt.active {
  background: rgba(62, 163, 74, 0.15);
  color: #2f8a3a;
}
.opt.sel {
  background: linear-gradient(135deg, #8fd35f, #2f7d3a);
  color: #fff;
  font-weight: 700;
}
.none {
  margin: 6px;
  font-size: 13px;
}
</style>
