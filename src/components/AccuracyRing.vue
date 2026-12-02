<script setup>
import { computed } from 'vue'
import { useCountUp } from './useCountUp.js'

const props = defineProps({
  value: { type: Number, default: null }, // 0..100
  size: { type: Number, default: 92 },
  label: { type: String, default: '' },
  dark: { type: Boolean, default: false }, // qora donalar o'yinchisi
})
const R = 40
const C = 2 * Math.PI * R
const shown = useCountUp(() => props.value ?? 0, { duration: 1200 })
const offset = computed(() => C * (1 - Math.max(0, Math.min(100, shown.value)) / 100))
const tone = computed(() => {
  const v = props.value ?? 0
  if (v >= 85) return ['#3ec1ff', '#1b8fd1']
  if (v >= 70) return ['#5ad08a', '#2a9d5c']
  if (v >= 55) return ['#ffc94a', '#e6a118']
  return ['#ff8a7a', '#e5484d']
})
const gid = 'g' + Math.random().toString(36).slice(2, 8)
</script>

<template>
  <div class="ring" :style="{ width: size + 'px' }">
    <svg :width="size" :height="size" viewBox="0 0 100 100">
      <defs>
        <linearGradient :id="gid" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" :stop-color="tone[0]" />
          <stop offset="100%" :stop-color="tone[1]" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" :r="R" class="track" />
      <circle
        cx="50"
        cy="50"
        :r="R"
        class="bar"
        :stroke="`url(#${gid})`"
        :stroke-dasharray="C"
        :stroke-dashoffset="offset"
      />
      <text x="50" y="49" class="num">{{ value == null ? '—' : shown.toFixed(1) }}</text>
      <text x="50" y="64" class="pct">%</text>
    </svg>
    <div class="lbl">
      <span class="pc" :class="{ dark }"></span>
      <span>{{ label }}</span>
    </div>
  </div>
</template>

<style scoped>
.ring {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
svg {
  transform: rotate(-90deg);
  filter: drop-shadow(0 6px 14px rgba(42, 171, 238, 0.18));
}
.track {
  fill: none;
  stroke: var(--soft-2);
  stroke-width: 9;
}
.bar {
  fill: none;
  stroke-width: 9;
  stroke-linecap: round;
}
.num,
.pct {
  transform: rotate(90deg);
  transform-origin: 50px 50px;
  text-anchor: middle;
  fill: var(--text);
}
.num {
  font-size: 19px;
  font-weight: 800;
  dominant-baseline: middle;
}
.pct {
  font-size: 10px;
  fill: var(--muted);
  font-weight: 600;
}
.lbl {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  max-width: 100%;
}
.lbl span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pc {
  width: 12px;
  height: 12px;
  border-radius: 4px;
  background: #f4f6f8;
  border: 1px solid rgba(0, 0, 0, 0.2);
  flex: 0 0 12px;
}
.pc.dark {
  background: #1d232a;
}
</style>
