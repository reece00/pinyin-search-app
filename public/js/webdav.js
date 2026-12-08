import { trace } from './ui-utils.js'
import { createWebDavBackup, restoreWebDavBackup, validateWebDavBackup } from './backup-storage.js'

const endpointKey = 'addressBookWebDavEndpoint'
const defaultEndpoint = 'https://192.168.12.100:8087/'
const backupFile = 'pinyin-search-app_localStorage.txt'

function parseEndpoint(value) {
  let url
  try { url = new URL(value) } catch { throw new Error('请输入完整的 HTTPS 文件夹地址') }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('请使用不含用户名、密码、查询参数或片段的 HTTPS 文件夹地址')
  }
  url.pathname = url.pathname.replace(/\/*$/, '/')
  return url
}

export function configureWebDav() {
  try {
    const value = prompt('请输入 WebDAV 文件夹地址（不含备份文件名或登录信息）。留空可恢复默认地址。', localStorage.getItem(endpointKey) || defaultEndpoint)
    if (value === null) return null
    if (!value.trim()) {
      localStorage.removeItem(endpointKey)
      return null
    }
    const url = parseEndpoint(value.trim())
    localStorage.setItem(endpointKey, url.href)
    return url
  } catch (error) {
    alert(error.message)
    return null
  }
}

async function request(method, url, body) {
  trace('WEBDAV', 'request_start', { method, url });
  try {
    const res = await fetch(url, {
      method,
      ...(body === undefined ? {} : { body, headers: { 'Content-Type': 'application/json' } }),
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer'
    })
    trace('WEBDAV', 'request_done', { method, url, status: res.status });
    return res
  } catch (err) {
    trace('WEBDAV', 'request_error', { method, url, error: err.message }, { level: 'error' });
    return { error: err }
  }
}

async function checkedRequest(method, url, body) {
  const response = await request(method, url, body)
  if (response?.error) throw new Error('无法连接 WebDAV，请检查地址或跨域设置')
  if (response.status === 401 || response.status === 403) throw new Error(`WebDAV 拒绝访问（${response.status}）`)
  return response
}

let busy = false

async function runWebDavSync(mode, saveDraft) {
  if (busy) {
    alert('已有 WebDAV 操作正在进行')
    return
  }
  busy = true
  try {
    const saved = localStorage.getItem(endpointKey)
    const base = parseEndpoint(saved || defaultEndpoint)
    const url = new URL(backupFile, base)
    if (mode === 'restore') {
      const response = await checkedRequest('GET', url)
      if (response.status === 404) throw new Error('远端没有可恢复的备份')
      if (!response.ok) throw new Error(`下载失败（${response.status}）`)
      const { snapshot, count } = validateWebDavBackup(await response.text())
      if (!confirm(`备份已校验，包含 ${count} 个文件。恢复会替换本机备忘录，先保留可撤销的本地副本，不删除远端备份。继续？`)) return
      saveDraft()
      restoreWebDavBackup(snapshot)
      alert('已恢复，远端备份保留。可在「更多」中撤销上次恢复。')
      window.location.reload()
      return
    }

    if (mode === 'upload') {
      const response = await checkedRequest('PROPFIND', url)
      const exists = response.status === 207 || response.status === 200
      if (!exists && response.status !== 404) throw new Error(`检查远端备份失败（${response.status}）`)
      if (!confirm(exists ? '覆盖现有远端备份？本机数据不会改变。' : '把本机备忘录和设置上传为远端备份？')) return
      saveDraft()
      const result = await checkedRequest('PUT', url, createWebDavBackup())
      if (!result.ok) throw new Error(`上传失败（${result.status}）`)
      alert('备份已上传')
    }
  } catch (error) {
    alert(error instanceof SyntaxError ? '备份不是有效的 JSON，未恢复' : error.message)
  } finally {
    busy = false
  }
}

export { runWebDavSync }
