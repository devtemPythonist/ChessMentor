import { Engine, workerTransport } from './engine.js'

let engine = null

// Butun ilova uchun bitta umumiy Stockfish nusxasi
export function useEngine() {
  if (!engine) {
    const url = new URL('engine/stockfish-19-lite-single.js', document.baseURI).href
    engine = new Engine(workerTransport(url))
  }
  return engine
}
