<script>
// Tahlil natijalari keshi: o'yin id + chuqurlik
const analysisCache = new Map()
</script>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, shallowRef } from 'vue'
import { Chess } from 'chess.js'
import BoardView from './BoardView.vue'
import EvalBar from './EvalBar.vue'
import EvalGraph from './EvalGraph.vue'
import TrainingPanel from './TrainingPanel.vue'
import AccuracyRing from './AccuracyRing.vue'
import { parseGame, analyzeGame, CLASSES, CLASS_ORDER, BAD_CLASSES, evalText } from '../analysis/analyze.js'
import { useEngine } from '../engine/useEngine.js'
import { store, recordAnalysis, setTaskResult } from '../services/store.js'

const props = defineProps({
  game: { type: Object, required: true },
  depth: { type: Number, default: 14 },
})
const emit = defineEmits(['back'])

const engine = useEngine()
const parsed = shallowRef(null)
const parseError = ref('')
try {
  parsed.value = parseGame(props.game.pgn)
} catch (e) {
  parseError.value = "PGN o'qib bo'lmadi: " + (e && e.message ? e.message : e)
}

const ply = ref(0)
const maxPly = computed(() => (parsed.value ? parsed.value.moves.length : 0))
const orientation = ref(props.game.myColor || 'w')
const showArrow = ref(true)
const tab = ref('moves')
const analysis = shallowRef(null)
const liveEvals = ref([])
const progress = ref({ done: 0, total: 0, running: false, error: '' })
const variation = ref(null) // {fens, sans, ucis, idx}
const trainBoard = ref(null)
const trainRef = ref(null)

// ---------- Tahlil ----------
let runId = 0
async function runAnalysis() {
  if (!parsed.value) return
  const key = `${props.game.id}|${props.depth}`
  const my = ++runId
  if (analysisCache.has(key)) {
    analysis.value = analysisCache.get(key)
    liveEvals.value = analysis.value.evals
    progress.value = { done: 1, total: 1, running: false, error: '' }
    return
  }
  analysis.value = null
  liveEvals.value = new Array(parsed.value.fens.length).fill(null)
  progress.value = { done: 0, total: parsed.value.fens.length, running: true, error: '' }
  try {
    await engine.newGame()
    const res = await analyzeGame(props.game.pgn, {
      engine,
      depth: props.depth,
      isCancelled: () => my !== runId,
      onProgress: (done, total, ev, i) => {
        if (my !== runId) return
        const arr = liveEvals.value.slice()
        arr[i] = ev
        liveEvals.value = arr
        progress.value = { done, total, running: true, error: '' }
      },
    })
    if (my !== runId) return
    analysisCache.set(key, res)
    try {
      recordAnalysis(props.game, res, props.depth)
    } catch (e) {
      console.warn('Tarixga saqlab bo\'lmadi', e)
    }
    analysis.value = res
    progress.value = { done: res.fens.length, total: res.fens.length, running: false, error: '' }
  } catch (e) {
    if (my !== runId) return
    progress.value = { ...progress.value, running: false, error: "Tahlil xatosi: " + (e && e.message ? e.message : e) }
  }
}
onMounted(runAnalysis)
watch(() => props.depth, runAnalysis)
onBeforeUnmount(() => {
  runId++
  window.removeEventListener('keydown', onKey)
})

// ---------- Joriy holat ----------
const moves = computed(() => (analysis.value ? analysis.value.moves : parsed.value ? parsed.value.moves : []))
const cur = computed(() => (ply.value > 0 ? moves.value[ply.value - 1] : null))
const curEval = computed(() => liveEvals.value[ply.value] || null)
const mine = (m) => !props.game.myColor || m.color === props.game.myColor
const myBad = computed(() => moves.value.filter((m) => m.cls && BAD_CLASSES.includes(m.cls) && mine(m)))
const graphMarks = computed(() =>
  moves.value.filter((m) => (m.cls === 'mistake' || m.cls === 'blunder') && mine(m)).map((m) => ({ ply: m.ply, cls: m.cls }))
)
const puzzles = computed(() =>
  analysis.value
    ? analysis.value.moves
        .filter((m) => (m.cls === 'mistake' || m.cls === 'blunder') && m.bestUci && mine(m))
        .map((m) => ({ ...m, id: `${props.game.id}#${m.ply}` }))
    : []
)

const board = computed(() => {
  if (tab.value === 'train' && trainBoard.value) return trainBoard.value
  if (variation.value) {
    const v = variation.value
    const u = v.idx > 0 ? v.ucis[v.idx - 1] : null
    return {
      fen: v.fens[v.idx],
      orientation: orientation.value,
      lastMove: u ? { from: u.slice(0, 2), to: u.slice(2, 4) } : null,
      arrow: null,
      badge: null,
      movable: null,
    }
  }
  const m = cur.value
  const fen = parsed.value ? parsed.value.fens[ply.value] : new Chess().fen()
  let arrow = null
  let badge = null
  if (m && m.cls) {
    badge = { square: m.to, sym: CLASSES[m.cls].sym, color: CLASSES[m.cls].color }
    if (showArrow.value && m.bestUci && m.cls !== 'best' && m.cls !== 'forced' && m.bestUci !== m.uci)
      arrow = { from: m.bestUci.slice(0, 2), to: m.bestUci.slice(2, 4) }
  }
  return {
    fen,
    orientation: orientation.value,
    lastMove: m ? { from: m.from, to: m.to } : null,
    arrow,
    badge,
    movable: null,
  }
})
const boardOrientation = computed(() => board.value.orientation)

const topPlayer = computed(() => (boardOrientation.value === 'w' ? props.game.black : props.game.white))
const bottomPlayer = computed(() => (boardOrientation.value === 'w' ? props.game.white : props.game.black))
const topColor = computed(() => (boardOrientation.value === 'w' ? 'b' : 'w'))
const bottomColor = computed(() => (boardOrientation.value === 'w' ? 'w' : 'b'))
function accOf(c) {
  const a = analysis.value?.summary?.[c]?.accuracy
  return a == null ? null : a.toFixed(1)
}

// ---------- Navigatsiya ----------
function go(p) {
  variation.value = null
  ply.value = Math.max(0, Math.min(maxPly.value, p))
}
function onKey(e) {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
  if (tab.value === 'train') return
  if (e.key === 'ArrowLeft') {
    if (variation.value) variation.value.idx = Math.max(0, variation.value.idx - 1)
    else go(ply.value - 1)
    e.preventDefault()
  } else if (e.key === 'ArrowRight') {
    if (variation.value) variation.value.idx = Math.min(variation.value.fens.length - 1, variation.value.idx + 1)
    else go(ply.value + 1)
    e.preventDefault()
  }
}
onMounted(() => window.addEventListener('keydown', onKey))

function prevBad() {
  const list = myBad.value.filter((m) => m.ply < ply.value)
  if (list.length) go(list[list.length - 1].ply)
}
function nextBad() {
  const m = myBad.value.find((m) => m.ply > ply.value)
  if (m) go(m.ply)
}
const hasPrevBad = computed(() => myBad.value.some((m) => m.ply < ply.value))
const hasNextBad = computed(() => myBad.value.some((m) => m.ply > ply.value))

function showBestLine() {
  const m = cur.value
  if (!m || !m.bestPv || !m.bestPv.length) return
  const c = new Chess(m.fenBefore)
  const fens = [m.fenBefore]
  const sans = []
  const ucis = []
  for (const u of m.bestPv.slice(0, 10)) {
    try {
      const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' })
      sans.push(mv.san)
      ucis.push(u)
      fens.push(c.fen())
    } catch {
      break
    }
  }
  variation.value = { fens, sans, ucis, idx: 1, startNo: m.moveNo, startColor: m.color }
}
function varLabel(i) {
  const v = variation.value
  // i — 0 dan boshlangan yurish indeksi
  const plyIdx = i + (v.startColor === 'b' ? 1 : 0)
  const no = v.startNo + Math.floor(plyIdx / 2)
  if (plyIdx % 2 === 0) return `${no}. ${v.sans[i]}`
  return i === 0 ? `${no}... ${v.sans[i]}` : v.sans[i]
}

// ---------- Yurishlar ro'yxati ----------
const rows = computed(() => {
  const out = []
  for (const m of moves.value) {
    if (m.color === 'w' || !out.length) out.push({ no: m.moveNo, w: null, b: null })
    const r = out[out.length - 1]
    if (m.color === 'w') r.w = m
    else r.b = m
  }
  return out
})
const listEl = ref(null)
watch(ply, async () => {
  await nextTick()
  const el = listEl.value?.querySelector('.mv.cur')
  if (el && listEl.value) {
    const box = listEl.value
    const top = el.offsetTop - box.offsetTop
    if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 30) box.scrollTop = top - box.clientHeight / 2
  }
})
function markOf(m) {
  if (!m || !m.cls) return ''
  return ['inaccuracy', 'mistake', 'blunder'].includes(m.cls) ? CLASSES[m.cls].sym : ''
}

// ---------- Mashq ----------
function onBoardMove(mv) {
  if (tab.value === 'train' && trainRef.value) trainRef.value.onUserMove(mv)
}
watch(tab, (t) => {
  if (t !== 'train') trainBoard.value = null
  variation.value = null
})

const pct = computed(() => (progress.value.total ? Math.round((progress.value.done / progress.value.total) * 100) : 0))
const curExplain = computed(() => cur.value && cur.value.explain)
const TABS = [
  { key: 'moves', label: 'Yurishlar' },
  { key: 'summary', label: 'Xulosa' },
  { key: 'train', label: '🎯 Mashq' },
]
const tabIdx = computed(() => TABS.findIndex((t) => t.key === tab.value))
const maxCount = computed(() => {
  if (!analysis.value) return 1
  const s = analysis.value.summary
  return Math.max(1, ...CLASS_ORDER.map((k) => Math.max(s.w.counts[k], s.b.counts[k])))
})
const REASON_IC = { allowMate: '☠️', missedMate: '🎯', loss: '📉', gain: '💎', positional: '🧭', mate: '🏁' }
function lineIcon(i) {
  if (i === 0) return (curExplain.value && REASON_IC[curExplain.value.reason]) || '•'
  const l = curExplain.value.lines[i]
  if (l.startsWith('Eng yaxshi')) return '✅'
  if (l.startsWith('Raqib')) return '⚔️'
  return '•'
}
function initial(n) {
  return (n || '?').slice(0, 1).toUpperCase()
}
</script>

<template>
  <div class="gv">
    <div class="gv-top">
      <button class="ghost back" @click="emit('back')">
        <span class="arr">←</span> Orqaga
      </button>
      <div class="gv-title">
        <b>{{ game.white.name }} <span class="muted">vs</span> {{ game.black.name }}</b>
        <span v-if="game.opening" class="muted">{{ game.opening }}</span>
      </div>
      <a v-if="game.url" :href="game.url" target="_blank" rel="noopener" class="ext" title="Chesscom'da ochish">↗</a>
    </div>

    <p v-if="parseError" class="error">{{ parseError }}</p>

    <div v-else class="cols">
      <!-- Chap ustun -->
      <div class="left">
        <div class="pbar">
          <span class="ava" :class="topColor">{{ initial(topPlayer.name) }}</span>
          <b class="pname">{{ topPlayer.name }}</b>
          <span v-if="topPlayer.rating" class="rt">{{ topPlayer.rating }}</span>
          <Transition name="fade">
            <span v-if="accOf(topColor)" class="acc">{{ accOf(topColor) }}%</span>
          </Transition>
        </div>
        <div class="board-row">
          <EvalBar
            :style="{ visibility: tab === 'train' ? 'hidden' : 'visible' }"
            :ev="curEval"
            :orientation="boardOrientation"
          />
          <div class="board-box">
            <BoardView
              :fen="board.fen"
              :orientation="board.orientation"
              :last-move="board.lastMove"
              :arrow="board.arrow"
              :badge="board.badge"
              :hint-square="board.hintSquare || null"
              :movable="board.movable"
              @move="onBoardMove"
            />
          </div>
        </div>
        <div class="pbar">
          <span class="ava" :class="bottomColor">{{ initial(bottomPlayer.name) }}</span>
          <b class="pname">{{ bottomPlayer.name }}</b>
          <span v-if="bottomPlayer.rating" class="rt">{{ bottomPlayer.rating }}</span>
          <Transition name="fade">
            <span v-if="accOf(bottomColor)" class="acc">{{ accOf(bottomColor) }}%</span>
          </Transition>
        </div>

        <div v-if="tab !== 'train'" class="controls">
          <button @click="go(0)" title="Boshiga" :disabled="ply === 0">⏮</button>
          <button @click="go(ply - 1)" title="Oldingi" :disabled="ply === 0">◀</button>
          <span class="plyc">{{ ply }}<small>/{{ maxPly }}</small></span>
          <button @click="go(ply + 1)" title="Keyingi" :disabled="ply === maxPly">▶</button>
          <button @click="go(maxPly)" title="Oxiriga" :disabled="ply === maxPly">⏭</button>
          <span class="sep"></span>
          <button @click="orientation = orientation === 'w' ? 'b' : 'w'" title="Taxtani aylantirish">⇅</button>
          <button :class="{ on: showArrow }" @click="showArrow = !showArrow" title="Eng yaxshi yurish strelkasi">➚</button>
        </div>

        <EvalGraph
          v-if="tab !== 'train'"
          :evals="liveEvals"
          :ply="ply"
          :marks="graphMarks"
          :complete="!!analysis"
          @select="go"
        />
      </div>

      <!-- O'ng ustun -->
      <div class="right">
        <Transition name="fade">
          <div v-if="progress.running" class="card progress">
            <div class="ptop">
              <span class="knight">♞</span>
              <span class="ptext">Stockfish tahlil qilmoqda…</span>
              <b class="pnum">{{ pct }}%</b>
            </div>
            <div class="ptrack"><div class="pfill" :style="{ width: pct + '%' }"></div></div>
          </div>
        </Transition>
        <p v-if="progress.error" class="error">{{ progress.error }}</p>

        <div v-if="tab !== 'train'" class="card explain">
          <Transition name="swap" mode="out-in">
            <div v-if="variation" key="var" class="ex-body">
              <div class="ex-head"><span class="cls-pill big" style="background: #31b545; color: #31b545"><span style="color:#fff">★</span></span><b>Eng yaxshi davom</b></div>
              <div class="chips-line">
                <button
                  v-for="(s, i) in variation.sans"
                  :key="i"
                  class="san"
                  :class="{ on: variation.idx === i + 1 }"
                  :style="{ animationDelay: i * 0.04 + 's' }"
                  @click="variation.idx = i + 1"
                >
                  {{ varLabel(i) }}
                </button>
              </div>
              <button class="ghost" @click="variation = null">✕ O'yinga qaytish</button>
            </div>
            <div v-else-if="!cur" key="start" class="ex-body">
              <div class="start-ic">♟</div>
              <p class="muted">Boshlang'ich pozitsiya. ▶ yoki → tugmasi bilan yurishlarni ko'ring.</p>
              <p v-if="analysis && myBad.length" class="hint-line">
                Sizda <b>{{ myBad.length }}</b> ta noaniqlik/xato bor — «Keyingi xato» bilan ularga o'ting.
              </p>
            </div>
            <div v-else :key="'m' + ply + (cur.cls || '')" class="ex-body">
              <div class="ex-head">
                <span
                  v-if="cur.cls"
                  class="cls-pill big"
                  :style="{ background: CLASSES[cur.cls].color, color: CLASSES[cur.cls].color }"
                  ><span style="color: #fff">{{ CLASSES[cur.cls].sym }}</span></span
                >
                <span v-else class="mini-spin"></span>
                <span class="mv-name">
                  <b>{{ cur.moveNo }}{{ cur.color === 'w' ? '.' : '...' }} {{ cur.san }}</b>
                  <small v-if="cur.cls" :style="{ color: CLASSES[cur.cls].color }">{{ CLASSES[cur.cls].label }}</small>
                </span>
                <span class="ev">{{ evalText(curEval) }}</span>
              </div>
              <template v-if="curExplain">
                <p class="ex-title" :style="{ color: cur.cls ? CLASSES[cur.cls].color : null }">{{ curExplain.title }}</p>
                <ul class="ex-lines">
                  <li v-for="(l, i) in curExplain.lines" :key="i" :style="{ animationDelay: 0.08 + i * 0.07 + 's' }">
                    <span class="li-ic">{{ lineIcon(i) }}</span><span>{{ l }}</span>
                  </li>
                </ul>
                <p v-if="curExplain.tip" class="tip"><span>💡</span>{{ curExplain.tip.replace(/^Maslahat:\s*/, '') }}</p>
                <button
                  v-if="cur.bestPv && cur.bestPv.length && cur.cls !== 'best' && cur.cls !== 'forced'"
                  class="primary"
                  @click="showBestLine"
                >
                  ▶ Eng yaxshi davomni ko'rish
                </button>
              </template>
              <div v-else class="skel-lines"><span></span><span></span><span></span></div>
            </div>
          </Transition>
          <div v-if="!variation" class="nav-bad">
            <button :disabled="!hasPrevBad" @click="prevBad">⟵ Oldingi xato</button>
            <button :disabled="!hasNextBad" @click="nextBad">Keyingi xato ⟶</button>
          </div>
        </div>

        <div class="tabs">
          <span class="tab-pill" :style="{ transform: `translateX(${tabIdx * 100}%)` }"></span>
          <button
            v-for="t in TABS"
            :key="t.key"
            :class="{ on: tab === t.key }"
            :disabled="t.key === 'train' && !analysis"
            @click="tab = t.key"
          >
            {{ t.label }}
          </button>
        </div>

        <Transition name="swap" mode="out-in">
          <div v-if="tab === 'moves'" key="moves" ref="listEl" class="card movelist">
            <div v-for="r in rows" :key="r.no" class="mrow">
              <span class="no">{{ r.no }}</span>
              <button v-if="r.w" class="mv" :class="{ cur: ply === r.w.ply }" @click="go(r.w.ply)">
                <span v-if="r.w.cls" class="cdot" :style="{ background: CLASSES[r.w.cls].color }"></span>
                {{ r.w.san }}<sup v-if="markOf(r.w)" :style="{ color: CLASSES[r.w.cls].color }">{{ markOf(r.w) }}</sup>
              </button>
              <span v-else class="mv empty">…</span>
              <button v-if="r.b" class="mv" :class="{ cur: ply === r.b.ply }" @click="go(r.b.ply)">
                <span v-if="r.b.cls" class="cdot" :style="{ background: CLASSES[r.b.cls].color }"></span>
                {{ r.b.san }}<sup v-if="markOf(r.b)" :style="{ color: CLASSES[r.b.cls].color }">{{ markOf(r.b) }}</sup>
              </button>
              <span v-else class="mv empty"></span>
            </div>
          </div>

          <div v-else-if="tab === 'summary'" key="summary" class="card summary">
            <p v-if="!analysis" class="muted">Tahlil tugashini kuting…</p>
            <template v-else>
              <div class="rings">
                <AccuracyRing :value="analysis.summary.w.accuracy" :label="game.white.name" />
                <span class="vs-big">VS</span>
                <AccuracyRing :value="analysis.summary.b.accuracy" :label="game.black.name" dark />
              </div>
              <div class="cbars">
                <div v-for="(k, i) in CLASS_ORDER" :key="k" class="cbar" :style="{ animationDelay: i * 0.05 + 's' }">
                  <span class="cv l">{{ analysis.summary.w.counts[k] }}</span>
                  <span class="track l">
                    <span
                      class="fill"
                      :style="{ width: (analysis.summary.w.counts[k] / maxCount) * 100 + '%', background: CLASSES[k].color, animationDelay: 0.2 + i * 0.06 + 's' }"
                    ></span>
                  </span>
                  <span class="cname">
                    <span class="cls-pill sm" :style="{ background: CLASSES[k].color, color: CLASSES[k].color }"
                      ><span style="color: #fff">{{ CLASSES[k].sym }}</span></span
                    >
                    {{ CLASSES[k].label }}
                  </span>
                  <span class="track r">
                    <span
                      class="fill"
                      :style="{ width: (analysis.summary.b.counts[k] / maxCount) * 100 + '%', background: CLASSES[k].color, animationDelay: 0.2 + i * 0.06 + 's' }"
                    ></span>
                  </span>
                  <span class="cv r">{{ analysis.summary.b.counts[k] }}</span>
                </div>
              </div>
            </template>
          </div>

          <div v-else-if="tab === 'train' && analysis" key="train" class="card">
            <TrainingPanel
              ref="trainRef"
              :puzzles="puzzles"
              :engine="engine"
              :initial-results="store.taskResults"
              @board="trainBoard = $event"
              @result="setTaskResult"
            />
          </div>
        </Transition>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gv-top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.back {
  padding: 8px 12px;
  font-weight: 600;
}
.back .arr {
  display: inline-block;
  transition: transform 0.25s var(--spring);
}
.back:hover .arr {
  transform: translateX(-3px);
}
.gv-title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}
.gv-title b,
.gv-title span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.gv-title span {
  font-size: 12px;
}
.ext {
  width: 36px;
  height: 36px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: var(--accent-soft);
  font-weight: 700;
  text-decoration: none;
}
.cols {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
@media (min-width: 900px) {
  .cols {
    flex-direction: row;
    align-items: flex-start;
  }
  .left {
    flex: 0 0 min(560px, 50vw);
    position: sticky;
    top: 24px;
  }
  .right {
    flex: 1;
    min-width: 0;
  }
}
.left {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.right {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* O'yinchi panellari */
.pbar {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  padding-left: 32px;
}
.ava {
  width: 28px;
  height: 28px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 13px;
  box-shadow: var(--shadow-sm);
}
.ava.w {
  background: linear-gradient(135deg, #ffffff, #dfe8f1);
  color: #1c2733;
  border: 1px solid var(--border);
}
.ava.b {
  background: linear-gradient(135deg, #3a4654, #151c24);
  color: #fff;
}
.pname {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rt {
  font-size: 12px;
  color: var(--muted);
}
.acc {
  margin-left: auto;
  background: var(--grad);
  color: #fff;
  border-radius: 8px;
  padding: 2px 8px;
  font-weight: 700;
  font-size: 13px;
  box-shadow: var(--glow);
}
.board-row {
  display: flex;
  gap: 6px;
  align-items: stretch;
}
.board-box {
  flex: 1;
  min-width: 0;
}

/* Boshqaruv paneli */
.controls {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: 32px;
  padding: 5px;
  background: var(--card-glass);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow-sm);
}
.controls button {
  flex: 1;
  font-size: 16px;
  padding: 8px 0;
  background: transparent;
  border-radius: 10px;
}
.controls button:hover:not(:disabled) {
  background: var(--accent-soft);
  color: var(--accent);
}
.controls button.on {
  background: var(--grad);
  color: #fff;
  box-shadow: var(--glow);
}
.plyc {
  min-width: 48px;
  text-align: center;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.plyc small {
  color: var(--muted);
  font-weight: 500;
}
.sep {
  width: 1px;
  align-self: stretch;
  background: var(--border);
  margin: 4px 2px;
}

/* Tahlil jarayoni */
.progress {
  padding: 12px 14px;
}
.ptop {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 14px;
}
.knight {
  font-size: 20px;
  display: inline-block;
  animation: knightHop 0.9s var(--ease) infinite;
  color: var(--accent);
}
@keyframes knightHop {
  0%,
  100% {
    transform: translateY(0) rotate(0);
  }
  40% {
    transform: translateY(-7px) rotate(-12deg);
  }
  70% {
    transform: translateY(0) rotate(6deg);
  }
}
.pnum {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  color: var(--accent);
}
.ptrack {
  height: 8px;
  background: var(--soft-2);
  border-radius: 99px;
  overflow: hidden;
}
.pfill {
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, #6fd1ff, #2aabee, #6fd1ff);
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
  transition: width 0.35s var(--ease);
  box-shadow: 0 0 12px rgba(42, 171, 238, 0.6);
}

/* Izoh kartasi */
.explain {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 180px;
}
.ex-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ex-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cls-pill.big {
  min-width: 38px;
  height: 38px;
  font-size: 15px;
  border-radius: 12px;
  animation: pop 0.5s var(--spring) both;
}
.cls-pill.sm {
  min-width: 22px;
  height: 18px;
  font-size: 10px;
  padding: 0 4px;
  box-shadow: none;
}
.mv-name {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}
.mv-name b {
  font-size: 17px;
}
.mv-name small {
  font-weight: 700;
  font-size: 12px;
}
.ev {
  margin-left: auto;
  font-family: ui-monospace, monospace;
  font-weight: 700;
  background: var(--soft);
  padding: 4px 9px;
  border-radius: 9px;
  font-size: 14px;
}
.ex-title {
  font-weight: 800;
  font-size: 16px;
  margin: 2px 0 0;
}
.ex-lines {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ex-lines li {
  display: flex;
  gap: 8px;
  line-height: 1.45;
  background: var(--soft);
  padding: 8px 10px;
  border-radius: 12px;
  animation: fadeUp 0.45s var(--ease) both;
}
.li-ic {
  flex: 0 0 auto;
}
.tip {
  display: flex;
  gap: 8px;
  font-size: 14px;
  line-height: 1.45;
  background: var(--grad-soft);
  border: 1px solid color-mix(in srgb, var(--accent) 25%, transparent);
  padding: 10px 12px;
  border-radius: 12px;
  margin: 0;
  animation: fadeUp 0.5s var(--ease) 0.3s both;
}
.start-ic {
  font-size: 34px;
  animation: floaty 3s ease-in-out infinite;
}
.ex-body p {
  margin: 0;
}
.hint-line {
  background: var(--accent-soft);
  padding: 8px 10px;
  border-radius: 10px;
}
.mini-spin {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 3px solid var(--soft-2);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
}
.skel-lines {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.skel-lines span {
  height: 14px;
  border-radius: 7px;
  background: linear-gradient(90deg, var(--soft) 0%, var(--soft-2) 50%, var(--soft) 100%);
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
.skel-lines span:nth-child(2) {
  width: 80%;
}
.skel-lines span:nth-child(3) {
  width: 60%;
}
.nav-bad {
  display: flex;
  gap: 8px;
}
.nav-bad button {
  flex: 1;
  font-size: 14px;
}
.chips-line {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.san {
  padding: 5px 10px;
  font-size: 14px;
  animation: pop 0.4s var(--spring) both;
}
.san.on {
  background: var(--grad);
  color: #fff;
  box-shadow: var(--glow);
}

/* Tablar */
.tabs {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  background: var(--card-glass);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 4px;
}
.tab-pill {
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  width: calc((100% - 8px) / 3);
  border-radius: 10px;
  background: var(--grad);
  box-shadow: var(--glow);
  transition: transform 0.45s var(--spring);
}
.tabs button {
  position: relative;
  z-index: 1;
  background: none;
  padding: 9px 6px;
  color: var(--muted);
  font-size: 14px;
}
.tabs button:hover:not(:disabled) {
  background: none;
  transform: none;
  color: var(--text);
}
.tabs button.on {
  color: #fff;
  font-weight: 700;
}

/* Yurishlar ro'yxati */
.movelist {
  max-height: 340px;
  overflow-y: auto;
  padding: 6px;
  position: relative;
  scroll-behavior: smooth;
}
.mrow {
  display: grid;
  grid-template-columns: 34px 1fr 1fr;
  align-items: center;
  border-radius: 8px;
}
.mrow:nth-child(odd) {
  background: var(--soft);
}
.no {
  color: var(--muted);
  font-size: 12px;
  padding-left: 8px;
  font-variant-numeric: tabular-nums;
}
.mv {
  display: flex;
  align-items: center;
  gap: 6px;
  background: transparent;
  text-align: left;
  padding: 5px 8px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
}
.mv:hover:not(:disabled) {
  background: var(--accent-soft);
  transform: none;
}
.mv.cur {
  background: var(--grad);
  color: #fff;
  box-shadow: var(--glow);
}
.cdot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 7px;
}
.mv.cur .cdot {
  box-shadow: 0 0 0 2px #fff;
}
.mv.empty {
  color: var(--muted);
}
sup {
  font-weight: 800;
  margin-left: -3px;
}
.mv.cur sup {
  color: #fff !important;
}

/* Xulosa */
.rings {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  justify-items: center;
  gap: 6px;
  margin: 4px 0 16px;
}
.vs-big {
  font-weight: 900;
  font-size: 13px;
  color: var(--muted);
  background: var(--soft);
  padding: 6px 8px;
  border-radius: 10px;
}
.cbars {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.cbar {
  display: grid;
  grid-template-columns: 22px 1fr auto 1fr 22px;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  animation: fadeUp 0.45s var(--ease) both;
}
.cname {
  display: flex;
  align-items: center;
  gap: 5px;
  font-weight: 600;
  min-width: 112px;
  justify-content: center;
}
.cv {
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.cv.l {
  text-align: right;
}
.track {
  height: 8px;
  background: var(--soft);
  border-radius: 99px;
  overflow: hidden;
  display: flex;
}
.track.l {
  justify-content: flex-end;
}
.fill {
  height: 100%;
  border-radius: 99px;
  animation: grow 0.9s var(--ease) both;
}
.track.l .fill {
  transform-origin: right;
}
.track.r .fill {
  transform-origin: left;
}
@keyframes grow {
  from {
    transform: scaleX(0);
  }
}
@media (max-width: 420px) {
  .cname {
    min-width: 92px;
    font-size: 12px;
  }
}
/* Telefon: ixcham — "Orqaga" yuqori panelda bor */
@media (max-width: 899px) {
  .gv-top {
    display: none;
  }
}
</style>
