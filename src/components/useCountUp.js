import { ref, watch, onBeforeUnmount } from 'vue'

// Raqamni silliq "sanab" ko'rsatadi (motion uchun)
export function useCountUp(source, { duration = 900 } = {}) {
  const value = ref(0)
  let raf = 0
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  function run(to) {
    cancelAnimationFrame(raf)
    if (to == null || Number.isNaN(to)) {
      value.value = 0
      return
    }
    const from = value.value
    if (reduce) {
      value.value = to
      return
    }
    const t0 = performance.now()
    const step = (t) => {
      const k = Math.min(1, (t - t0) / duration)
      const e = 1 - Math.pow(1 - k, 3)
      value.value = from + (to - from) * e
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
  }
  watch(source, run, { immediate: true })
  onBeforeUnmount(() => cancelAnimationFrame(raf))
  return value
}
