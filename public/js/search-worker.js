import './vendor/pinyin-pro-3.29.5.js'
import { createSearchIndex, setPinyinLib } from './search-engine.js'

setPinyinLib(globalThis.pinyinPro)
const searchIndex = createSearchIndex()
self.addEventListener('message', ({ data: { id, order, updates, query } }) => {
  self.postMessage({ id, ...searchIndex(order, updates, query) })
})
