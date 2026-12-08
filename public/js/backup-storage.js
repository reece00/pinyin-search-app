const filesKey = 'addressBookData'
const settingsKey = 'addressBookSettings'
const checkpointKey = 'addressBookBeforeWebDavRestore'
const keys = [filesKey, settingsKey]

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readLocalSnapshot() {
  return Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]))
}

export function validateWebDavBackup(text) {
  const payload = JSON.parse(text)
  if (!object(payload) || typeof payload[filesKey] !== 'string') {
    throw new Error('备份缺少文件数据')
  }
  const files = JSON.parse(payload[filesKey])
  if (!object(files) || Object.keys(files).length === 0) {
    throw new Error('备份没有可恢复的文件')
  }
  for (const [name, file] of Object.entries(files)) {
    if (!name.trim() || ['__proto__', 'constructor', 'prototype'].includes(name) ||
        !object(file) || typeof file.content !== 'string' ||
        (Object.hasOwn(file, 'lastModified') && !Number.isFinite(file.lastModified))) {
      throw new Error('备份中有无法识别的文件记录')
    }
  }

  const snapshot = { [filesKey]: payload[filesKey] }
  if (Object.hasOwn(payload, settingsKey)) {
    if (typeof payload[settingsKey] !== 'string') throw new Error('备份设置格式无效')
    const settings = JSON.parse(payload[settingsKey])
    if (!object(settings)) throw new Error('备份设置格式无效')
    for (const key of ['showFilename', 'autoScrollOnOpen', 'passwordModeEnabled']) {
      if (Object.hasOwn(settings, key) && typeof settings[key] !== 'boolean') {
        throw new Error('备份设置格式无效')
      }
    }
    if ((Object.hasOwn(settings, 'darkMode') && !['system', 'light', 'dark'].includes(settings.darkMode)) ||
        (Object.hasOwn(settings, 'textSize') && !['small', 'standard', 'large'].includes(settings.textSize)) ||
        (Object.hasOwn(settings, 'autoExitMinutes') &&
          (!Number.isFinite(settings.autoExitMinutes) || settings.autoExitMinutes < 0))) {
      throw new Error('备份设置格式无效')
    }
    snapshot[settingsKey] = payload[settingsKey]
  }
  return { snapshot, count: Object.keys(files).length }
}

export function createWebDavBackup() {
  const data = JSON.stringify(Object.fromEntries(
    Object.entries(readLocalSnapshot()).filter(([, value]) => value !== null)
  ))
  validateWebDavBackup(data)
  return data
}

function writeSnapshot(snapshot) {
  // 先写能释放空间的键，减少恢复时遇到容量限制的机会。
  const delta = key => (snapshot[key]?.length ?? 0) - (localStorage.getItem(key)?.length ?? 0)
  const changes = keys.filter(key => Object.hasOwn(snapshot, key)).sort((a, b) => delta(a) - delta(b))
  for (const key of changes) {
    if (snapshot[key] === null) localStorage.removeItem(key)
    else localStorage.setItem(key, snapshot[key])
  }
}

function applySnapshot(snapshot, previous) {
  try {
    writeSnapshot(snapshot)
  } catch {
    try {
      writeSnapshot(previous)
    } catch {
      throw new Error('写入失败，已保留恢复前副本，可用「撤销上次恢复」重试')
    }
    throw new Error('写入失败，已恢复本机原数据')
  }
}

export function restoreWebDavBackup(snapshot) {
  const previous = readLocalSnapshot()
  try {
    localStorage.setItem(checkpointKey, JSON.stringify({ version: 1, snapshot: previous }))
  } catch {
    throw new Error('无法保存本地副本，未覆盖本机数据')
  }
  applySnapshot(snapshot, previous)
}

export function hasRestoreCheckpoint() {
  return localStorage.getItem(checkpointKey) !== null
}

export function undoWebDavRestore() {
  const checkpoint = JSON.parse(localStorage.getItem(checkpointKey))
  if (checkpoint?.version !== 1 || !object(checkpoint.snapshot) || !keys.every(key =>
    Object.hasOwn(checkpoint.snapshot, key) &&
    (checkpoint.snapshot[key] === null || typeof checkpoint.snapshot[key] === 'string')
  )) throw new Error('没有可用的本地副本')
  const previous = readLocalSnapshot()
  applySnapshot(checkpoint.snapshot, previous)
  localStorage.removeItem(checkpointKey)
}
