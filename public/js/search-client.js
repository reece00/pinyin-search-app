import { createSearchIndex } from './search-engine.js'

let worker = null
let unavailable = false
let knownFiles = new Map()
let pending = null
let id = 0
const literalSearch = createSearchIndex()
let literalFiles = new Map()

function sendChanges(previous, files) {
  return files.filter(([name, content]) => previous.get(name) !== content || !previous.has(name))
}

function fallback() {
  const request = pending
  if (!request) return
  // 不在失败事件回调内同步工作，给首屏和输入一次绘制机会。
  setTimeout(() => {
    if (pending !== request) return
    const { files, query, onComplete } = request
    pending = null
    const result = literalSearch(files.map(([name]) => name), sendChanges(literalFiles, files), query)
    literalFiles = new Map(files)
    onComplete(result, true)
  }, 0)
}

function getWorker() {
  if (worker || unavailable) return worker
  try {
    const instance = new Worker(new URL('./search-worker.js', import.meta.url), { type: 'module' })
    worker = instance
    instance.addEventListener('message', ({ data }) => {
      if (worker !== instance || data.id !== pending?.id) return
      const { onComplete } = pending
      pending = null
      onComplete(data, false)
    })
    const fail = () => {
      if (worker !== instance) return
      instance.terminate()
      worker = null
      unavailable = true
      knownFiles.clear()
      fallback()
    }
    instance.addEventListener('error', fail)
    instance.addEventListener('messageerror', fail)
  } catch {
    unavailable = true
  }
  return worker
}

export function warmupSearch() {
  const afterLoad = () => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(getWorker, { timeout: 1800 })
    } else {
      setTimeout(getWorker, 300)
    }
  }
  if (document.readyState === 'complete') afterLoad()
  else window.addEventListener('load', afterLoad, { once: true })
}

export function cancelSearch() {
  pending = null
}

export function requestSearch(files, query, onComplete) {
  const request = { id: ++id, files, query, onComplete }
  pending = request
  const instance = getWorker()
  if (!instance) { fallback(); return }
  try {
    instance.postMessage({
      id: request.id,
      order: files.map(([name]) => name),
      updates: sendChanges(knownFiles, files),
      query
    })
    knownFiles = new Map(files)
  } catch {
    instance.terminate()
    worker = null
    unavailable = true
    knownFiles.clear()
    fallback()
  }
}
