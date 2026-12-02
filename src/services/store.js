// Ilova holati: sozlamalar, tahlil tarixi va mashqlar (localStorage'da saqlanadi)
import { reactive, watch } from 'vue'
import { load, save } from './chesscom.js'

const MAX_HISTORY = 60
const MAX_TASKS = 400

export const store = reactive({
  settings: {
    depth: load('depth', 14),
    username: load('username', ''),
  },
  recentUsers: load('recentUsers', []), // oxirgi yuklangan niklar
  history: load('history', []), // [{ id, game, analyzedAt, depth, acc:{w,b}, bad }]
  tasks: load('tasks', []), // [{ id, gameId, source, ...puzzle }]
  taskResults: load('taskResults', {}), // id -> 'solved' | 'helped' | 'revealed'
})

watch(() => store.settings.depth, (v) => save('depth', v))
watch(() => store.settings.username, (v) => save('username', v))
watch(() => store.recentUsers, (v) => save('recentUsers', v), { deep: true })
watch(() => store.history, (v) => save('history', v), { deep: true })
watch(() => store.tasks, (v) => save('tasks', v), { deep: true })
watch(() => store.taskResults, (v) => save('taskResults', v), { deep: true })

function fmtSource(game) {
  const opp = game.myColor === 'b' ? game.white : game.black
  const vs = game.myColor ? `vs ${opp.name}` : `${game.white.name} — ${game.black.name}`
  if (!game.endTime) return vs
  const d = new Date(game.endTime)
  return `${vs} · ${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`
}

// Tahlil tugaganda chaqiriladi: tarixga va mashqlarga qo'shadi
export function recordAnalysis(game, analysis, depth) {
  const mine = (m) => !game.myColor || m.color === game.myColor
  const bad = analysis.moves.filter((m) => ['inaccuracy', 'mistake', 'blunder'].includes(m.cls) && mine(m)).length
  const entry = {
    id: game.id,
    game: { ...game },
    analyzedAt: Date.now(),
    depth,
    acc: { w: analysis.summary.w.accuracy, b: analysis.summary.b.accuracy },
    bad,
  }
  store.history = [entry, ...store.history.filter((h) => h.id !== game.id)].slice(0, MAX_HISTORY)

  const source = fmtSource(game)
  const newTasks = analysis.moves
    .filter((m) => (m.cls === 'mistake' || m.cls === 'blunder') && m.bestUci && mine(m))
    .map((m) => ({
      id: `${game.id}#${m.ply}`,
      gameId: game.id,
      source,
      addedAt: Date.now(),
      ply: m.ply,
      moveNo: m.moveNo,
      color: m.color,
      san: m.san,
      cls: m.cls,
      fenBefore: m.fenBefore,
      evalBefore: m.evalBefore,
      bestUci: m.bestUci,
      bestSan: m.bestSan,
      bestPvSan: (m.bestPvSan || []).slice(0, 8),
      explain: { tip: m.explain && m.explain.tip },
    }))
  const ids = new Set(newTasks.map((t) => t.id))
  store.tasks = [...newTasks, ...store.tasks.filter((t) => !ids.has(t.id) && t.gameId !== game.id)].slice(0, MAX_TASKS)
}

export function rememberUser(u) {
  const name = u.trim()
  if (!name) return
  store.recentUsers = [name, ...store.recentUsers.filter((x) => x.toLowerCase() !== name.toLowerCase())].slice(0, 6)
}

export function setTaskResult(id, r) {
  store.taskResults = { ...store.taskResults, [id]: r }
}

export function clearHistory() {
  store.history = []
}
export function clearTasks() {
  store.tasks = []
  store.taskResults = {}
}
