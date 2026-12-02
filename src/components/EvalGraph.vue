<script setup>
import { computed, ref } from 'vue'
import { winPct, CLASSES } from '../analysis/analyze.js'

const props = defineProps({
  evals: { type: Array, default: () => [] }, // ply bo'yicha (0..N), bo'sh bo'lishi mumkin
  ply: { type: Number, default: 0 },
  marks: { type: Array, default: () => [] }, // [{ply, cls}]
  complete: { type: Boolean, default: false },
})
const emit = defineEmits(['select'])

const W = 600
const H = 120
const n = computed(() => Math.max(1, props.evals.length - 1))
const x = (i) => (i / n.value) * W
const y = (p) => 6 + (H - 12) * (1 - p / 100)

const points = computed(() => {
  const pts = []
  props.evals.forEach((ev, i) => {
    if (ev) pts.push([x(i), y(winPct(ev))])
  })
  return pts
})
// Silliq egri chiziq (Catmull-Rom -> Bezier)
const line = computed(() => {
  const p = points.value
  if (!p.length) return ''
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i]
    const p1 = p[i]
    const p2 = p[i + 1]
    const p3 = p[i + 2] || p2
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d
})
const area = computed(() => {
  const p = points.value
  if (!p.length) return ''
  return `${line.value} L${p[p.length - 1][0].toFixed(1)},${H} L${p[0][0].toFixed(1)},${H} Z`
})
const dots = computed(() =>
  props.marks
    .filter((m) => props.evals[m.ply])
    .map((m) => ({ ...m, cx: x(m.ply), cy: y(winPct(props.evals[m.ply])), color: CLASSES[m.cls].color }))
)
const curY = computed(() => (props.evals[props.ply] ? y(winPct(props.evals[props.ply])) : H / 2))

const hover = ref(null)
function idxAt(e) {
  const r = e.currentTarget.getBoundingClientRect()
  const rel = (e.clientX - r.left) / r.width
  return Math.max(0, Math.min(props.evals.length - 1, Math.round(rel * n.value)))
}
function onClick(e) {
  emit('select', idxAt(e))
}
function onMove(e) {
  hover.value = idxAt(e)
}
</script>

<template>
  <div class="gwrap">
    <svg
      class="graph"
      :viewBox="`0 0 ${W} ${H}`"
      preserveAspectRatio="none"
      @click="onClick"
      @pointermove="onMove"
      @pointerleave="hover = null"
      role="img"
      aria-label="Baho grafigi"
    >
      <defs>
        <linearGradient id="egArea" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#6fd1ff" stop-opacity="0.95" />
          <stop offset="0.5" stop-color="#2aabee" stop-opacity="0.55" />
          <stop offset="1" stop-color="#2aabee" stop-opacity="0.12" />
        </linearGradient>
        <linearGradient id="egLine" x1="0" x2="1">
          <stop offset="0" stop-color="#9be3ff" />
          <stop offset="1" stop-color="#ffffff" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" :width="W" :height="H" class="bg" />
      <line x1="0" :x2="W" :y1="H / 2" :y2="H / 2" class="mid" />
      <path :d="area" fill="url(#egArea)" class="area" />
      <path :key="complete ? 'done' : 'live'" :d="line" class="ln" :class="{ drawn: complete }" pathLength="1" />
      <line v-if="hover != null" :x1="x(hover)" :x2="x(hover)" y1="0" :y2="H" class="hov" />
      <line :x1="x(ply)" :x2="x(ply)" y1="0" :y2="H" class="cursor" />
    </svg>
    <!-- Nuqtalar HTML'da: preserveAspectRatio=none ularni cho'zmasligi uchun -->
    <span
      v-for="(d, i) in dots"
      :key="d.ply"
      class="dot"
      :style="{ left: (d.cx / W) * 100 + '%', top: (d.cy / H) * 100 + '%', background: d.color, animationDelay: 0.6 + i * 0.07 + 's' }"
    ></span>
    <span class="cur-dot" :style="{ left: (x(ply) / W) * 100 + '%', top: (curY / H) * 100 + '%' }"></span>
  </div>
</template>

<style scoped>
.gwrap {
  position: relative;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: var(--shadow-sm);
}
.graph {
  width: 100%;
  height: 96px;
  display: block;
  cursor: crosshair;
}
.bg {
  fill: #1c2a38;
}
.mid {
  stroke: rgba(255, 255, 255, 0.25);
  stroke-width: 1;
  stroke-dasharray: 4 5;
  vector-effect: non-scaling-stroke;
}
.area {
  transition: d 0.5s var(--ease);
}
.ln {
  fill: none;
  stroke: url(#egLine);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
  transition: d 0.5s var(--ease);
}
.ln.drawn {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: drawLine 1.3s var(--ease) forwards;
}
@keyframes drawLine {
  to {
    stroke-dashoffset: 0;
  }
}
.hov {
  stroke: rgba(255, 255, 255, 0.35);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.cursor {
  stroke: #ffd84a;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
  transition: x1 0.35s var(--ease), x2 0.35s var(--ease);
}
.dot,
.cur-dot {
  position: absolute;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.dot {
  width: 10px;
  height: 10px;
  border: 2px solid #fff;
  box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.15);
  animation: pop 0.5s var(--spring) both;
}
.cur-dot {
  width: 12px;
  height: 12px;
  background: #ffd84a;
  box-shadow: 0 0 0 4px rgba(255, 216, 74, 0.3), 0 0 14px rgba(255, 216, 74, 0.8);
  transition: left 0.35s var(--ease), top 0.35s var(--ease);
}
@media (max-width: 899px) {
  .graph {
    height: 60px;
  }
}
</style>
