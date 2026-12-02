// UCI Stockfish wrapper. Transport: { send(cmd), onLine(fn), terminate() }
// Brauzerda — Web Worker, Node'da (testlar uchun) — require('stockfish').

export class Engine {
  constructor(transport) {
    this.t = transport
    this.listeners = new Set()
    this.queue = Promise.resolve()
    this.t.onLine((line) => {
      if (typeof line !== 'string') return
      for (const fn of [...this.listeners]) fn(line)
    })
    this.ready = this._init()
  }

  _waitFor(pred) {
    return new Promise((resolve) => {
      const fn = (line) => {
        if (pred(line)) {
          this.listeners.delete(fn)
          resolve(line)
        }
      }
      this.listeners.add(fn)
    })
  }

  async _init() {
    const uciok = this._waitFor((l) => l.startsWith('uciok'))
    this.t.send('uci')
    await uciok
    this.t.send('setoption name Hash value 32')
    await this.isReady()
  }

  isReady() {
    const p = this._waitFor((l) => l.startsWith('readyok'))
    this.t.send('isready')
    return p
  }

  newGame() {
    return this._enqueue(async () => {
      this.t.send('ucinewgame')
      await this.isReady()
    })
  }

  _enqueue(job) {
    const run = this.queue.then(() => this.ready).then(job)
    this.queue = run.catch(() => {})
    return run
  }

  analyze(fen, { depth = 14 } = {}) {
    return this._enqueue(
      () =>
        new Promise((resolve) => {
          let last = { score: null, pv: [], depth: 0 }
          const fn = (line) => {
            if (line.startsWith('info ')) {
              const info = parseInfo(line)
              if (info) last = info
            } else if (line.startsWith('bestmove')) {
              this.listeners.delete(fn)
              const bm = line.split(/\s+/)[1]
              resolve({
                bestmove: bm && bm !== '(none)' ? bm : null,
                score: last.score || { type: 'cp', value: 0 },
                pv: last.pv.length ? last.pv : bm && bm !== '(none)' ? [bm] : [],
                depth: last.depth,
              })
            }
          }
          this.listeners.add(fn)
          this.t.send(`position fen ${fen}`)
          this.t.send(`go depth ${depth}`)
        })
    )
  }

  // Bir nechta eng yaxshi variant (MultiPV). Natija: [{ multipv, score, pv, depth }]
  analyzeMulti(fen, { depth = 14, multipv = 3 } = {}) {
    return this._enqueue(
      () =>
        new Promise((resolve) => {
          const lines = new Map()
          const fn = (line) => {
            if (line.startsWith('info ')) {
              const info = parseInfo(line, true)
              if (info) lines.set(info.multipv, info)
            } else if (line.startsWith('bestmove')) {
              this.listeners.delete(fn)
              this.t.send('setoption name MultiPV value 1')
              resolve([...lines.values()].sort((a, b) => a.multipv - b.multipv))
            }
          }
          this.listeners.add(fn)
          this.t.send(`setoption name MultiPV value ${multipv}`)
          this.t.send(`position fen ${fen}`)
          this.t.send(`go depth ${depth}`)
        })
    )
  }

  terminate() {
    try {
      this.t.send('quit')
    } catch {}
    this.t.terminate()
  }
}

export function parseInfo(line, anyMultipv = false) {
  const tok = line.split(/\s+/)
  if (tok.includes('lowerbound') || tok.includes('upperbound')) return null
  const mpvIdx = tok.indexOf('multipv')
  const multipv = mpvIdx >= 0 ? parseInt(tok[mpvIdx + 1], 10) : 1
  if (!anyMultipv && multipv !== 1) return null
  const sIdx = tok.indexOf('score')
  const pvIdx = tok.indexOf('pv')
  if (sIdx < 0 || pvIdx < 0) return null
  const type = tok[sIdx + 1]
  const value = parseInt(tok[sIdx + 2], 10)
  if ((type !== 'cp' && type !== 'mate') || Number.isNaN(value)) return null
  const dIdx = tok.indexOf('depth')
  return {
    multipv,
    score: { type, value },
    pv: tok.slice(pvIdx + 1),
    depth: dIdx >= 0 ? parseInt(tok[dIdx + 1], 10) : 0,
  }
}

export function workerTransport(url) {
  const w = new Worker(url)
  let handler = () => {}
  w.onmessage = (e) => handler(e.data)
  return {
    send: (cmd) => w.postMessage(cmd),
    onLine: (fn) => (handler = fn),
    terminate: () => w.terminate(),
  }
}
