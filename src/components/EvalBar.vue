<script setup>
import { computed } from 'vue'
import { winPct, evalText } from '../analysis/analyze.js'

const props = defineProps({
  ev: { type: Object, default: null },
  orientation: { type: String, default: 'w' },
})
const white = computed(() => (props.ev ? winPct(props.ev) : 50))
const text = computed(() => (props.ev ? evalText(props.ev) : '…'))
const whiteLeads = computed(() => white.value >= 50)
</script>

<template>
  <div class="evalbar" :class="{ flipped: orientation === 'b' }" :title="`Oqning g'alaba ehtimoli: ${white.toFixed(0)}%`">
    <div class="white" :style="{ height: white + '%' }"></div>
    <span class="mid"></span>
    <span class="txt" :class="whiteLeads ? 'on-white' : 'on-black'">{{ text }}</span>
  </div>
</template>

<style scoped>
.evalbar {
  position: relative;
  width: 26px;
  flex: 0 0 26px;
  background: linear-gradient(180deg, #2b3947, #1a2430);
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column-reverse;
  box-shadow: inset 0 0 0 1px var(--border), var(--shadow-sm);
}
.evalbar.flipped {
  flex-direction: column;
}
.white {
  background: linear-gradient(180deg, #ffffff, #dfeaf4);
  transition: height 0.7s var(--spring);
  box-shadow: 0 0 14px rgba(111, 209, 255, 0.55);
}
.mid {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1px;
  background: rgba(42, 171, 238, 0.6);
}
.txt {
  position: absolute;
  left: 0;
  right: 0;
  font-size: 8.5px;
  font-weight: 800;
  text-align: center;
  letter-spacing: -0.3px;
  transition: color 0.3s;
}
.txt.on-white {
  color: #1b5f8c;
  bottom: 5px;
}
.txt.on-black {
  color: #cfe6f7;
  top: 5px;
}
.flipped .txt.on-white {
  top: 5px;
  bottom: auto;
}
.flipped .txt.on-black {
  bottom: 5px;
  top: auto;
}
</style>
