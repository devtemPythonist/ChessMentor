// Mashqlar xaritasi: olamlar, darajalar va foydalanuvchi progressi
import { reactive, watch, computed } from 'vue'
import data from '../data/puzzles.json'
import { load, save } from './chesscom.js'

export const THEMES = {
  mateIn1: { name: '1 yurishda mat', icon: '👑', desc: "Bitta yurish bilan mat qiling. Avval barcha shaxlarni ko'rib chiqing." },
  mateIn2: { name: '2 yurishda mat', icon: '♛', desc: "Ikki yurishda mat. Birinchi yurish ko'pincha majburlovchi shax yoki qurbonlik bo'ladi." },
  mateIn3: { name: '3 yurishda mat', icon: '♚', desc: 'Uch yurishda mat: raqib shohini bosqichma-bosqich qamang.' },
  hangingPiece: { name: 'Himoyasiz dona', icon: '🎯', desc: 'Himoyasiz qolgan donani toping va uni oling.' },
  backRankMate: { name: 'Orqa qator mati', icon: '🧱', desc: "Shoh o'z piyodalari ortida qamalgan — orqa qatorda ruh yoki farzin bilan mat bering." },
  fork: { name: 'Vilka', icon: '🍴', desc: 'Bitta dona bilan bir vaqtda ikki (yoki undan ko\'p) donaga hujum qiling.' },
  pin: { name: "Bog'lash", icon: '📌', desc: "Donani bog'lang: u ortidagi qimmatroq dona tufayli qimirlay olmasin." },
  skewer: { name: 'Rentgen', icon: '🗡️', desc: 'Qimmat donaga hujum qiling — u qochgach, ortidagi donani oling.' },
  discoveredAttack: { name: 'Ochilgan hujum', icon: '💥', desc: "Bir donani surib, ortidagi donaning hujum chizig'ini oching." },
  deflection: { name: "Chalg'itish", icon: '↪️', desc: "Himoyachi donani o'z vazifasidan chalg'iting." },
  attraction: { name: 'Jalb qilish', icon: '🧲', desc: 'Raqib donasini (ko\'pincha shohni) noqulay katakka tortib keling.' },
  sacrifice: { name: 'Qurbonlik', icon: '🔥', desc: 'Material qurbon qiling — evaziga mat yoki kattaroq foyda oling.' },
  smotheredMate: { name: "Bo'g'ilgan mat", icon: '🐴', desc: "Shoh o'z donalari bilan o'ralgan — ot bilan mat bering." },
  promotion: { name: 'Piyoda farzinga', icon: '⬆️', desc: 'Piyodani oxirgi qatorga olib chiqib, farzinga aylantiring.' },
  kingsideAttack: { name: 'Shohga hujum', icon: '⚔️', desc: 'Raqib shohiga hujum qiling — shaxlar va tahdidlarni qidiring.' },
  endgame: { name: 'Endshpil', icon: '🏁', desc: "Donalar kam qolgan — har bir yurish aniq bo'lishi kerak." },
  trappedPiece: { name: 'Qamalgan dona', icon: '🪤', desc: "Raqib donasining qochadigan joyi yo'q — uni qamab oling." },
  intermezzo: { name: 'Oraliq yurish', icon: '⏸️', desc: 'Kutilgan yurish o\'rniga avval kuchliroq oraliq yurish qiling.' },
  defensiveMove: { name: 'Himoya', icon: '🛡️', desc: 'Xavfni bartaraf eting: eng yaxshi himoya yurishini toping.' },
  quietMove: { name: 'Sokin yurish', icon: '🤫', desc: "Shax ham, urish ham emas — lekin hal qiluvchi sokin yurish." },
  clearance: { name: "Yo'l ochish", icon: '🧹', desc: "Boshqa donangiz uchun katak yoki chiziqni bo'shating." },
  advancedPawn: { name: "O'tgan piyoda", icon: '🚶', desc: 'Oldinga o\'tgan piyodani farzinga yaqinlashtiring yoki raqibnikini to\'xtating.' },
  zugzwang: { name: 'Sugsvang', icon: '⛓️', desc: "Raqibni shunday holatga keltiringki, har qanday yurishi uning ahvolini yomonlashtirsin." },
  exposedKing: { name: 'Ochiq shoh', icon: '🎪', desc: 'Raqib shohi himoyasiz qolgan — hujumni kuchaytiring.' },
  mix: { name: 'Aralash', icon: '🎲', desc: "Turli mavzular aralash: o'rganganlaringizni sinab ko'ring." },
}

export const WORLD_STYLE = {
  w1: { grad: 'linear-gradient(135deg, #8fd35f, #3ea34a)', color: '#3ea34a', emoji: '🌱' },
  w2: { grad: 'linear-gradient(135deg, #4cc6ff, #1b8fd1)', color: '#1b8fd1', emoji: '⚡' },
  w3: { grad: 'linear-gradient(135deg, #a78bfa, #6d5ae6)', color: '#6d5ae6', emoji: '🔮' },
  w4: { grad: 'linear-gradient(135deg, #ffb347, #f26b3a)', color: '#f26b3a', emoji: '🔥' },
  w5: { grad: 'linear-gradient(135deg, #ff7a9a, #c2185b)', color: '#c2185b', emoji: '👑' },
}

export const WORLDS = data.worlds
// Barcha darajalar ketma-ket (olamlar bo'ylab)
export const LEVELS = WORLDS.flatMap((w) => w.levels.map((l) => ({ ...l, worldId: w.id, worldName: w.name })))
LEVELS.forEach((l, i) => (l.index = i))
export const MAX_STARS = LEVELS.length * 3

export const progress = reactive(load('puzzleProgress', {})) // levelId -> { stars }
watch(progress, (v) => save('puzzleProgress', v), { deep: true })

export function starsOf(id) {
  return (progress[id] && progress[id].stars) || 0
}
// Barcha darajalar ochiq: istalganidan boshlash mumkin
export function isUnlocked() {
  return true
}
export function completeLevel(id, stars) {
  const prev = starsOf(id)
  progress[id] = { stars: Math.max(prev, stars), at: Date.now() }
}
export function resetProgress() {
  for (const k of Object.keys(progress)) delete progress[k]
}

export const totalStars = computed(() => LEVELS.reduce((a, l) => a + starsOf(l.id), 0))
export const levelsDone = computed(() => LEVELS.filter((l) => starsOf(l.id) > 0).length)
export const currentIndex = computed(() => {
  const i = LEVELS.findIndex((l) => starsOf(l.id) === 0)
  return i === -1 ? LEVELS.length - 1 : i
})

export function rankTitle(done) {
  if (done >= LEVELS.length) return 'Grossmeyster'
  if (done >= 44) return 'Usta'
  if (done >= 33) return 'Nomzod'
  if (done >= 22) return 'Razryadli'
  if (done >= 10) return 'Havaskor'
  return 'Yangi boshlovchi'
}

// Lichess formati: fen — raqib yurishidan oldingi pozitsiya; moves[0] — raqib yurishi,
// keyin yechuvchi va raqib navbatma-navbat yuradi.
export function puzzleSide(p) {
  return p.fen.split(' ')[1] === 'w' ? 'b' : 'w'
}
