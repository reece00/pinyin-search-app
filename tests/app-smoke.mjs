import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const publicDir = path.join(rootDir, 'public')

// 轻量浏览器全局桩，用于验证核心模块能否正常导入与执行基本流程
const store = new Map()
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(String(k), String(v)),
  removeItem: k => store.delete(k),
  clear: () => store.clear()
}
Object.defineProperty(globalThis, 'navigator', {
  value: { userAgent: 'node-smoke', standalone: false },
  configurable: true
})
Object.defineProperty(globalThis, 'location', {
  value: { href: 'http://localhost:8080/', hostname: 'localhost', search: '' },
  configurable: true
})
globalThis.window = globalThis
globalThis.history = { state: null, pushState() {}, replaceState() {}, back() {} }
globalThis.addEventListener = () => {}
globalThis.document = {
  addEventListener() {},
  getElementById() { return null },
  readyState: 'complete'
}
globalThis.matchMedia = () => ({ matches: false })

const tests = []
const record = (name, pass, detail = '') => tests.push({ name, pass, detail })

// 1. 静态入口文件与关键资源存在性检查
{
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8')
  const refs = [
    'manifest.json',
    'css/tailwind.css',
    'css/styles.css',
    'js/app.js',
    'js/vendor/pinyin-pro-3.29.5.js',
    'js/vendor/workbox-window.prod.mjs',
    'js/pretext/layout.js',
    'js/search-worker.js'
  ]
  const missing = refs.filter(rel => !fs.existsSync(path.join(publicDir, rel)))
  const hasAppScript = html.includes('js/app.js')
  record('核心静态资源与入口脚本存在', missing.length === 0 && hasAppScript, missing.join(', '))
}

// 2. 扫描 public/js 相对 import 路径是否全部有效（防止重命名/删文件导致 404）
{
  const jsFiles = []
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) jsFiles.push(full)
    }
  }
  walk(path.join(publicDir, 'js'))

  const broken = []
  const importRe = /(?:import\s+(?:[^'"]*from\s+)?|import\s*\()\s*['"](\.[^'"]+)['"]/g
  for (const file of jsFiles) {
    if (file.includes(`${path.sep}vendor${path.sep}`)) continue
    const code = fs.readFileSync(file, 'utf8')
    for (const match of code.matchAll(importRe)) {
      const resolved = path.resolve(path.dirname(file), match[1])
      if (!fs.existsSync(resolved)) {
        broken.push(`${path.relative(publicDir, file)} -> ${match[1]}`)
      }
    }
  }
  record('JS 模块相对导入路径完整', broken.length === 0, broken.join('; '))
}

// 3. 核心状态与文件保存基本流程
{
  const appDataMod = await import('../public/js/app-data.js')
  appDataMod.loadDataFromLocalStorage()
  appDataMod.updateState({
    files: { 默认备忘录: { content: '测试地址\n测试备注', lastModified: 1 } },
    currentFile: '默认备忘录',
    isModified: true
  }, { saveData: true })
  appDataMod.saveCurrentFile({ memoEditor: { value: '测试地址\n已保存备注' } })
  const saved = JSON.parse(globalThis.localStorage.getItem('addressBookData'))
  record(
    'app-data 状态读写与保存流程',
    saved?.['默认备忘录']?.content === '测试地址\n已保存备注' && appDataMod.appData.isModified === false
  )
}

// 4. 备份校验、恢复与撤销基本流程（轻量冒烟）
{
  const backupMod = await import('../public/js/backup-storage.js')
  const raw = backupMod.createWebDavBackup()
  const { count } = backupMod.validateWebDavBackup(raw)
  const incoming = JSON.stringify({
    addressBookData: JSON.stringify({ 新文件: { content: '新地址\n新备注', lastModified: 2 } })
  })
  const { snapshot } = backupMod.validateWebDavBackup(incoming)
  backupMod.restoreWebDavBackup(snapshot)
  const canUndo = backupMod.hasRestoreCheckpoint()
  backupMod.undoWebDavRestore()
  const restored = JSON.parse(globalThis.localStorage.getItem('addressBookData'))
  record(
    '备份校验/恢复/撤销基本流程',
    count === 1 && canUndo && Boolean(restored?.['默认备忘录']) && !backupMod.hasRestoreCheckpoint()
  )
}

// 5. 导航层、PWA 助手与 WebDAV 模块加载冒烟
{
  const nav = await import('../public/js/navigation.js')
  const pwa = await import('../public/js/pwa-helper.js')
  const webdav = await import('../public/js/webdav.js')
  let dismissed = false
  nav.initNavigation({ search: { dismiss() { dismissed = true }, restore() { return false } } })
  nav.layerOpened('search')
  nav.layerClosed('search')
  const swStatus = pwa.getSWStatus()
  record(
    '导航/PWA/WebDAV 模块加载与基础调用',
    typeof swStatus === 'string' && typeof webdav.runWebDavSync === 'function' &&
      typeof webdav.configureWebDav === 'function' && !dismissed
  )
}

// 6. Pretext 1.0.0 跳转排版模块基本调用冒烟
{
  const pretext = await import('../public/js/pretext/layout.js')
  const ok = typeof pretext.prepare === 'function' && typeof pretext.layout === 'function'
  record('Pretext 排版模块导出可用', ok)
}

const passCount = tests.filter(t => t.pass).length
const failCount = tests.length - passCount
console.log(JSON.stringify({ total: tests.length, pass: passCount, fail: failCount, tests }, null, 2))
if (failCount > 0) process.exit(1)
