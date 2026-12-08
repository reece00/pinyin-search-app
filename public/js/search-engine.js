let pinyinLib = null
const pinyinCache = new Map()

export function setPinyinLib(lib) {
  pinyinLib = lib
  pinyinCache.clear()
}

function parseAddressContent(content) {
  if (!content) return []
  // 文本框将 CRLF 规范成 LF，搜索定位使用相同的字符索引。
  const parts = content.replace(/\r\n?/g, '\n').split(/(\n{2,})/)
  const entries = []
  let offset = 0
  for (const part of parts) {
    const blockStart = offset
    offset += part.length
    const heading = /^[^\n]*\S[^\n]*/m.exec(part)
    if (!heading) continue
    const address = heading[0].trim()
    const notes = part.slice(heading.index + heading[0].length).split('\n')
      .filter(line => line.trim()).join('\n').trim()
    if (!notes) continue
    const addressOffset = blockStart + heading.index + heading[0].length - heading[0].trimStart().length
    entries.push({ address, notes, addressOffset, pinyinIndex: generatePinyinIndex(address) })
  }
  return entries
}

function generatePinyinIndex(address) {
  if (!address || !pinyinLib) return ''
  if (pinyinCache.has(address)) return pinyinCache.get(address)
  const chineseChars = address.replace(/[^\u4e00-\u9fa5]/g, '')
  if (!chineseChars) return ''
  const pinyin = pinyinLib && typeof pinyinLib.pinyin === 'function'
    ? pinyinLib.pinyin(chineseChars, { pattern: 'first', type: 'array', toneType: 'none', v: true })
    : []
  const index = Array.isArray(pinyin) ? pinyin.join('').toLowerCase() : (typeof pinyin === 'string' ? pinyin.toLowerCase() : '')
  if (pinyinCache.size >= 20000) pinyinCache.clear()
  pinyinCache.set(address, index)
  return index
}

function splitAddressIntoWords(address) {
  if (!address) return []
  const words = []
  words.push(address)
  const separators = ['省', '市', '区', '县', '镇', '乡', '村', '路', '街', '巷', '号', '室', '单元', '栋', '层']
  let tempAddress = address
  separators.forEach(sep => {
    const parts = tempAddress.split(sep)
    if (parts.length > 1) {
      parts.forEach(part => { if (part.trim()) { words.push(part.trim() + sep) } })
      tempAddress = parts[parts.length - 1]
    }
  })
  for (let i = 0; i < address.length; i++) {
    for (let j = 2; j <= 4; j++) {
      if (i + j <= address.length) {
        const word = address.substr(i, j)
        if (/[\u4e00-\u9fa5]/.test(word)) { words.push(word) }
      }
    }
  }
  return Array.from(new Set(words))
}

function searchAddresses(addresses, query) {
  if (!query) return addresses
  const cleanQuery = query.toLowerCase().trim()
  const searchCache = new Map()
  return addresses.filter(item => {
    if (searchCache.has(item.address)) { return searchCache.get(item.address) }
    let isMatch = false
    if (item.pinyinIndex.includes(cleanQuery) || item.address.toLowerCase().includes(cleanQuery)) {
      isMatch = true
    } else if (pinyinLib) {
      const words = splitAddressIntoWords(item.address)
      isMatch = words.some(word => {
        const wordPinyin = generatePinyinIndex(word)
        return wordPinyin.includes(cleanQuery) || word.toLowerCase().includes(cleanQuery)
      })
    }
    searchCache.set(item.address, isMatch)
    return isMatch
  })
}

function highlightRanges(text, query) {
  if (!text || !query) return []
  const lowerQuery = query.toLowerCase()
  const lowerText = text.toLowerCase()
  if (lowerText.includes(lowerQuery)) {
    const matches = []
    let last = 0
    let pos
    while ((pos = lowerText.indexOf(lowerQuery, last)) !== -1) {
      last = pos + lowerQuery.length
      matches.push([pos, last])
    }
    return matches
  }

  // 2. 词组或拼音匹配逻辑
  if (!pinyinLib) return []
  const words = splitAddressIntoWords(text).filter(w => w && w !== text)
  const ranges = []
  words.forEach(word => {
    const lowerWord = word.toLowerCase()
    const wordPinyin = generatePinyinIndex(word)
    if (lowerWord.includes(lowerQuery) || wordPinyin.includes(lowerQuery)) {
      // 在文本中寻找该词的所有出现位置
      let last = 0
      let matchPos = 0
      while ((matchPos = text.indexOf(word, last)) !== -1) {
        ranges.push([matchPos, matchPos + word.length])
        last = matchPos + word.length
      }
    }
  })

  // 合并重叠区间并排序

  ranges.sort((a, b) => a[0] - b[0])
  const merged = []
  for (const r of ranges) {
    if (!merged.length || r[0] > merged[merged.length - 1][1]) {
      merged.push(r)
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], r[1])
    }
  }

  return merged
}

export function createSearchIndex() {
  const files = new Map()
  return (order, updates, query) => {
    const currentFiles = new Set(order)
    for (const key of files.keys()) {
      if (!currentFiles.has(key)) files.delete(key)
    }
    for (const [name, content] of updates) {
      files.set(name, parseAddressContent(content).map(item => ({ ...item, sourceFile: name })))
    }
    const addresses = order.flatMap(name => files.get(name) ?? [])
    const results = searchAddresses(addresses, query).map(item => ({
      ...item,
      titleHighlights: highlightRanges(item.address, query),
      noteHighlights: item.notes.split('\n', 3).map(line => highlightRanges(line, query))
    }))
    return { results, total: addresses.length }
  }
}

export const __test__ = { parseAddressContent, searchAddresses, splitAddressIntoWords, generatePinyinIndex, setPinyinLib }
