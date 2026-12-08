let pinyinLib = null

export function setPinyinLib(lib) {
  pinyinLib = lib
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
    entries.push({ address, notes, addressOffset })
  }
  return entries
}

function searchAddresses(addresses, query) {
  if (!query) return addresses
  const cleanQuery = query.toLowerCase().trim()
  if (!cleanQuery) return addresses
  const hasMatch = Boolean(pinyinLib && typeof pinyinLib.match === 'function')
  return addresses.filter(item =>
    item.address.toLowerCase().includes(cleanQuery) ||
    (hasMatch && Boolean(pinyinLib.match(item.address, cleanQuery, { continuous: true })))
  )
}

function highlightRanges(text, query) {
  if (!text || !query) return []
  const lowerQuery = query.toLowerCase()
  const lowerText = text.toLowerCase()
  const directPos = lowerText.indexOf(lowerQuery)
  if (directPos !== -1) {
    return [[directPos, directPos + lowerQuery.length]]
  }

  if (!pinyinLib || typeof pinyinLib.match !== 'function') return []
  const indices = pinyinLib.match(text, lowerQuery, { continuous: true })
  if (!Array.isArray(indices) || indices.length === 0) return []

  const merged = []
  for (const idx of indices) {
    if (!merged.length || idx > merged[merged.length - 1][1]) {
      merged.push([idx, idx + 1])
    } else {
      merged[merged.length - 1][1] = idx + 1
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

export const __test__ = { parseAddressContent, searchAddresses, setPinyinLib }
