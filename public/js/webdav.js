import { trace } from './ui-utils.js'
import { createWebDavBackup, restoreWebDavBackup, validateWebDavBackup } from './backup-storage.js'

const endpointKey = 'addressBookWebDavEndpoint'
const defaultEndpoint = 'https://192.168.12.100:8087/'
const backupPrefix = 'pinyin-search-app_localStorage'
const backupFile = `${backupPrefix}.txt`
const archiveDir = 'backups'

function buildTimestampedBackupPath(now = new Date()) {
  const pad = n => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`
  return `${archiveDir}/${backupPrefix}_${stamp}.txt`
}

async function uploadTimestampedBackup(base, payload) {
  await request('MKCOL', new URL(`${archiveDir}/`, base))
  const archivePath = buildTimestampedBackupPath()
  const res = await request('PUT', new URL(archivePath, base), payload)
  return { ok: !res?.error && res?.ok, archivePath }
}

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

async function runWebDavSync(saveDraft = () => {}) {
  if (busy) {
    alert('已有 WebDAV 操作正在进行')
    return
  }
  busy = true
  try {
    const saved = localStorage.getItem(endpointKey)
    const base = parseEndpoint(saved || defaultEndpoint)
    const url = new URL(backupFile, base)
    const checkRes = await checkedRequest('PROPFIND', url)
    const exists = checkRes.status === 207 || checkRes.status === 200
    if (!exists && checkRes.status !== 404) {
      throw new Error(`检查服务器文件失败（${checkRes.status}）`)
    }

    if (exists) {
      if (confirm('检测到服务器已有文件，是否下载覆盖本机？')) {
        const response = await checkedRequest('GET', url)
        if (!response.ok) throw new Error(`下载失败（${response.status}）`)
        const { snapshot, count } = validateWebDavBackup(await response.text())
        if (!confirm(`已校验备份，包含 ${count} 个文件。下载将覆盖本机数据（覆盖前会自动将本机当前数据按时间备份到服务器），继续？`)) return
        saveDraft()
        let localPayload = null
        try { localPayload = createWebDavBackup() } catch {}
        if (localPayload) {
          await uploadTimestampedBackup(base, localPayload)
        }
        restoreWebDavBackup(snapshot)
        const delRes = await request('DELETE', url)
        const delOK = !delRes?.error && delRes?.ok
        alert(delOK ? 'WebDAV 下载完成，已清理服务器中转文件' : 'WebDAV 下载完成，但清理服务器文件失败')
        window.location.reload()
        return
      }

      if (confirm('是否删除服务器上的文件（删除后可重新上传）？')) {
        const delRes = await checkedRequest('DELETE', url)
        alert(delRes.ok ? '已删除服务器文件' : `删除失败（${delRes.status}）`)
      }
      return
    }

    if (confirm('服务器暂无文件，是否将本机备忘录和设置上传到服务器？')) {
      saveDraft()
      const result = await checkedRequest('PUT', url, createWebDavBackup())
      if (!result.ok) throw new Error(`上传失败（${result.status}）`)
      alert('WebDAV 上传完成')
    }
  } catch (error) {
    alert(error instanceof SyntaxError ? '备份不是有效的 JSON，未下载覆盖' : error.message)
  } finally {
    busy = false
  }
}

export { runWebDavSync }
