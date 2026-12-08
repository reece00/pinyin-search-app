import { appData, updateState, saveDataToLocalStorage, saveCurrentFile } from './app-data.js'
import { showToast, trace } from './ui-utils.js'

import { layerOpened, layerClosed } from './navigation.js'
import { __test__ } from './search-engine.js'
import { cancelSearch, requestSearch, warmupSearch } from './search-client.js'

let lastSearchQuery = ''

function restoreSearchLayer(elements) {
  if (!lastSearchQuery) return false
  elements.searchInput.value = lastSearchQuery
  appData.searchQuery = lastSearchQuery
  elements.clearInputBtn.classList.remove('hidden')
  showSearchResultsPage(null, elements)
  performSearch(elements)
  return true
}

function createNewFile(elements) {
  const timestamp = new Date().getTime()
  let maxNumber = 0
  for (const filename in appData.files) {
    const match = filename.match(/^新备忘录(\d+)$/)
    if (match) {
      const number = parseInt(match[1], 10)
      if (number > maxNumber) {
        maxNumber = number
      }
    }
  }
  const defaultName = `新备忘录${maxNumber + 1}`
  const newFiles = { ...appData.files };
  newFiles[defaultName] = { content: '', lastModified: timestamp };
  updateState({ files: newFiles }, { saveData: true });
  openFile(defaultName, elements)
  showToast('新文件已创建', elements)
}

function openFile(filename, elements, { preserveDraft = false } = {}) {
  if (!appData.files[filename]) return false

  const doOpen = () => {
    const newFiles = { ...appData.files };
    newFiles[filename].lastModified = new Date().getTime();

    if (elements && elements.memoEditor) {
      const editor = elements.memoEditor
      const content = newFiles[filename].content || ''
      editor.value = content

      if (appData.autoScrollOnOpen && content) {
        editor.scrollTop = 1e9
      } else {
        editor.scrollTop = 0
      }
    }
    updateState({
      files: newFiles,
      currentFile: filename,
      isModified: false
    }, { saveData: true });

    if (elements && elements.filenameDisplay) {
      elements.filenameDisplay.textContent = filename
    }
  }

  if (appData.currentFile && appData.isModified) {
    const message = preserveDraft
      ? '当前文件有未保存的更改，是否保存并切换到搜索结果所在文件？'
      : '当前文件有未保存的更改，是否继续？'
    if (!confirm(message)) return false
    if (preserveDraft) saveCurrentFile(elements)
  }
  doOpen()
  return true
}

function handleNewFile(elements) {
  if (appData.currentFile && appData.isModified) {
    if (confirm('当前文件有未保存的更改，是否继续创建新文件？')) {
      createNewFile(elements)
    }
  } else {
    createNewFile(elements)
  }
}

function handleDeleteFile(filename, elements) {
  if (appData.currentFile === filename) {
    if (Object.keys(appData.files).length === 1) {
      showToast('至少需要保留一个文件', elements)
      return
    }
    if (confirm(`删除"${filename}"后，所有内容将丢失`)) {
      const newFiles = { ...appData.files }
      delete newFiles[filename]
      updateState({ files: newFiles, currentFile: null, isModified: false }, { saveData: true })

      const recentFiles = Object.keys(newFiles).sort((a, b) => newFiles[b].lastModified - newFiles[a].lastModified)
      if (recentFiles.length > 0) {
        openFile(recentFiles[0], elements)
      } else {
        createNewFile(elements)
      }
      closeFilePopup(elements)
      showToast('文件已删除', elements)
    }
  } else {
    if (confirm(`删除"${filename}"后，所有内容将丢失`)) {
      const newFiles = { ...appData.files }
      delete newFiles[filename]
      updateState({ files: newFiles }, { saveData: true })
      renderFileList(elements)
      showToast('文件已删除', elements)
    }
  }
}

function handleRenameFile(elements) {
  if (!appData.currentFile) {
    showToast('没有当前打开的文件', elements)
    return
  }
  const newFileName = window.prompt('请输入新的文件名:', appData.currentFile)
  if (newFileName === null) return
  const trimmedName = newFileName.trim()
  if (!trimmedName) {
    showToast('文件名不能为空', elements)
    return
  }
  if (trimmedName === appData.currentFile) return

  const newFiles = { ...appData.files }
  if (newFiles[trimmedName]) {
    if (confirm('文件名已存在，是否覆盖该文件的内容？')) {
      newFiles[trimmedName] = newFiles[appData.currentFile]
      delete newFiles[appData.currentFile]
      updateState({
        files: newFiles,
        currentFile: trimmedName
      }, { saveData: true })
      showToast('文件已重命名（已覆盖）', elements)
    }
    return
  }
  newFiles[trimmedName] = newFiles[appData.currentFile]
  delete newFiles[appData.currentFile]
  updateState({
    files: newFiles,
    currentFile: trimmedName
  }, { saveData: true })
  showToast('文件已重命名', elements)
}

function handleResetFilename(elements) {
  if (!appData.currentFile) {
    showToast('没有当前打开的文件', elements)
    return
  }
  const currentContent = appData.files[appData.currentFile].content
  if (!currentContent || !currentContent.trim()) {
    showToast('文件内容为空，无法重置文件名', elements)
    return
  }
  const lines = currentContent.split('\n').filter(line => line.trim())
  if (lines.length === 0) {
    showToast('文件内容为空，无法重置文件名', elements)
    return
  }
  const firstLine = lines[0].trim()
  if (firstLine.length > 20) {
    showToast('第一行文本过长（超过 20 字符），无法作为文件名', elements)
    return
  }

  const newFiles = { ...appData.files }
  if (newFiles[firstLine]) {
    if (confirm('文件名已存在，是否覆盖该文件的内容？')) {
      newFiles[firstLine] = newFiles[appData.currentFile]
      delete newFiles[appData.currentFile]
      updateState({
        files: newFiles,
        currentFile: firstLine
      }, { saveData: true })
      showToast('文件名已重置（已覆盖）', elements)
    }
    return
  }
  newFiles[firstLine] = newFiles[appData.currentFile]
  delete newFiles[appData.currentFile]
  updateState({
    files: newFiles,
    currentFile: firstLine
  }, { saveData: true })
  showToast('文件名已重置为第一行文本', elements)
}

function toggleFilePopup(elements) {
  if (elements.filePopup) {
    if (elements.filePopup.open) {
      elements.filePopup.close()
    } else {
      renderFileList(elements)
      elements.filePopup.showModal()
      layerOpened('files')
    }
  } else {
    console.error('filePopup element not found')
  }
}

function closeFilePopup(elements) {
  if (elements.filePopup) {
    elements.filePopup.close()
  } else {
    console.error('filePopup element not found')
  }
}

function renderFileList(elements) {
  if (!elements.fileList) {
    console.error('fileList element not found')
    return
  }
  elements.fileList.innerHTML = ''
  const filesOrder = Object.keys(appData.files)
  filesOrder.forEach(filename => {
    const fileItem = document.createElement('div')
    fileItem.className = `p-3 rounded-lg flex justify-between items-center ${appData.currentFile === filename ? 'bg-blue-50 dark:bg-blue-900/30 text-primary' : 'hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer'}`
    if (appData.currentFile !== filename) {
      fileItem.addEventListener('click', () => {
        if (openFile(filename, elements)) closeFilePopup(elements)
      })
    }
    const fileInfo = document.createElement('div')
    fileInfo.className = 'flex items-center'
    const fileIcon = document.createElement('span')
    fileIcon.className = 'mr-3 text-base'
    fileIcon.textContent = '📄'
    const fileName = document.createElement('div')
    fileName.className = 'text-sm'
    fileName.textContent = filename
    fileInfo.appendChild(fileIcon)
    fileInfo.appendChild(fileName)
    const fileActions = document.createElement('div')
    fileActions.className = 'flex items-center space-x-3'
    if (appData.currentFile === filename) {
      const currentBadge = document.createElement('span')
      currentBadge.className = 'text-sm bg-primary text-white px-3 py-1.5 rounded-full min-w-[72px] text-center'
      currentBadge.textContent = '当前'
      fileActions.appendChild(currentBadge)
    }
    const deleteBtn = document.createElement('button')
    deleteBtn.className = 'text-sm bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-3 py-1.5 rounded-full border border-red-200 dark:border-red-800/50 hover:bg-red-200 dark:hover:bg-red-800/70 min-w-[72px] transition-colors'
    deleteBtn.textContent = '删除'
    deleteBtn.addEventListener('click', (e) => { e.stopPropagation(); handleDeleteFile(filename, elements) })
    fileActions.appendChild(deleteBtn)
    fileItem.appendChild(fileInfo)
    fileItem.appendChild(fileActions)
    elements.fileList.appendChild(fileItem)
  })
}

let pretextLib = null

async function loadPretext() {
  if (pretextLib) return pretextLib
  try {
    // 改为本地引入，解决网络错误并提升稳定性
    const mod = await import('./pretext/layout.js')
    pretextLib = mod
    return pretextLib
  } catch (e) {
    console.error('Failed to load pretext locally, falling back to basic scroll', e)
    return null
  }
}

function buildHighlightFragment(text, ranges) {
  const frag = document.createDocumentFragment()
  // 根据区间构建 DOM
  let pos = 0
  for (const [start, end] of ranges) {
    if (start > pos) {
      frag.appendChild(document.createTextNode(text.substring(pos, start)))
    }
    const span = document.createElement('span')
    span.className = 'highlight'
    span.textContent = text.substring(start, end)
    frag.appendChild(span)
    pos = end
  }
  if (pos < text.length) {
    frag.appendChild(document.createTextNode(text.substring(pos)))
  }
  return frag
}

let renderRevision = 0

function renderSearchResults(results, elements) {
  const revision = ++renderRevision
  const list = elements.searchResultsList
  list.replaceChildren(elements.noResultsMessage)
  elements.noResultsMessage.classList.toggle('hidden', results.length > 0)
  elements.resultsCount.textContent = `已找到${results.length}项`
  function buildResult(item) {
    const resultItem = document.createElement('div')
    resultItem.className = 'p-3 bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700'
    const addressTitle = document.createElement('h3')
    addressTitle.className = 'text-base font-medium text-dark dark:text-gray-100'
    addressTitle.appendChild(buildHighlightFragment(item.address, item.titleHighlights))
    const notesContent = document.createElement('div')
    notesContent.className = 'text-sm text-gray-600 dark:text-gray-400 mt-2'
    if (item.notes) {
      const noteLines = item.notes.split('\n')
      noteLines.forEach((line, index) => {
        if (index < 3) {
          const noteLine = document.createElement('p')
          noteLine.className = 'mb-1'
          noteLine.appendChild(buildHighlightFragment(line, item.noteHighlights[index]))
          notesContent.appendChild(noteLine)
        } else if (index === 3) {
          const moreNote = document.createElement('p')
          moreNote.className = 'text-xs text-gray-400 dark:text-gray-500'
          moreNote.textContent = `...还有${noteLines.length - 3}行`
          notesContent.appendChild(moreNote)
        }
      })
    }
    resultItem.appendChild(addressTitle)
    resultItem.appendChild(notesContent)
    resultItem.addEventListener('click', async () => {
      if (!item.sourceFile) return
      if (item.sourceFile !== appData.currentFile &&
          !openFile(item.sourceFile, elements, { preserveDraft: true })) return
      showEditorPage(elements)
      elements.memoEditor.focus()
      await scrollToAddress(item, elements)
    })
    return resultItem
  }

  let index = 0
  function appendBatch() {
    if (revision !== renderRevision || elements.searchResultsPage.classList.contains('hidden')) return
    const fragment = document.createDocumentFragment()
    const end = Math.min(index + 24, results.length)
    while (index < end) fragment.appendChild(buildResult(results[index++]))
    list.appendChild(fragment)
    if (index < results.length) requestAnimationFrame(appendBatch)
  }
  appendBatch()
}

function showSearchResultsPage(results, elements) {
  elements.editorPage.classList.add('hidden')
  elements.searchResultsPage.classList.remove('hidden')
  if (elements.actionButtonsContainer) { elements.actionButtonsContainer.classList.add('hidden') }
  if (elements.searchResultsCloseContainer) { elements.searchResultsCloseContainer.classList.remove('hidden') }
  if (results) renderSearchResults(results, elements)
  lastSearchQuery = appData.searchQuery
  layerOpened('search')
}

function showEditorPage(elements) {
  cancelSearch()
  renderRevision++
  elements.editorPage.classList.remove('hidden')
  elements.searchResultsPage.classList.add('hidden')
  if (elements.actionButtonsContainer) { elements.actionButtonsContainer.classList.remove('hidden') }
  if (elements.searchResultsCloseContainer) { elements.searchResultsCloseContainer.classList.add('hidden') }
  layerClosed('search')
}

async function scrollToAddress({ address, addressOffset, sourceFile }, elements) {
  const editor = elements.memoEditor
  if (!editor || !address ||
      editor.value.slice(addressOffset, addressOffset + address.length) !== address) return

  const content = editor.value
  const lineStart = addressOffset === 0 ? 0 : content.lastIndexOf('\n', addressOffset - 1) + 1
  const textBefore = content.slice(0, lineStart)
  const pretext = await loadPretext()
  if (appData.currentFile !== sourceFile || editor.value !== content ||
      elements.editorPage.classList.contains('hidden')) return

  const style = window.getComputedStyle(editor)
  const fontSize = parseFloat(style.fontSize)
  const font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`
  const width = editor.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  const paddingTop = parseFloat(style.paddingTop)
  const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.5
  let targetScrollTop
  if (pretext) {
    try {
      const prepared = pretext.prepare(textBefore, font, { whiteSpace: 'pre-wrap' })
      const layoutResult = pretext.layout(prepared, width, lineHeight)
      targetScrollTop = layoutResult.height - editor.clientHeight / 2 + lineHeight / 2 + paddingTop
    } catch (e) {
      console.warn('Pretext layout failed, falling back to basic scroll', e)
    }
  }
  if (targetScrollTop === undefined) {
    const avgLineHeight = editor.scrollHeight / content.split('\n').length
    const lineIndex = textBefore.split('\n').length - 1
    targetScrollTop = avgLineHeight * lineIndex - editor.clientHeight / 2 + avgLineHeight / 2
  }

  targetScrollTop = Math.max(0, targetScrollTop)
  editor.setSelectionRange(addressOffset, addressOffset)
  editor.scrollTop = targetScrollTop
  requestAnimationFrame(() => {
    if (appData.currentFile === sourceFile && editor.value === content &&
        !elements.editorPage.classList.contains('hidden')) editor.scrollTop = targetScrollTop
  })
}

function clearSearchInput(elements) {
  elements.searchInput.value = ''
  appData.searchQuery = ''
  if (appData.debounceTimer) {
    clearTimeout(appData.debounceTimer)
    appData.debounceTimer = null
  }
  elements.clearInputBtn.classList.add('hidden')
  showEditorPage(elements)
}

function handleSearchInput(elements) {
  cancelSearch()
  const query = elements.searchInput.value.trim().toLowerCase()
  appData.searchQuery = query
  if (query) lastSearchQuery = query
  if (globalThis.__DEV__) { trace('SEARCH', 'input_change', { query }) }
  elements.clearInputBtn.classList.toggle('hidden', !query)
  if (!query) {
    if (appData.debounceTimer) { clearTimeout(appData.debounceTimer); appData.debounceTimer = null }
    showEditorPage(elements)
    return
  }
  if (appData.debounceTimer) { clearTimeout(appData.debounceTimer) }
  appData.debounceTimer = setTimeout(() => {
    appData.debounceTimer = null
    performSearch(elements)
  }, 300)
}

function handleSearchFocus(elements) {
  const query = elements.searchInput.value.trim().toLowerCase()
  if (query) {
    appData.searchQuery = query
    performSearch(elements)
  }
}

function performSearch(elements) {
  const query = appData.searchQuery
  if (!query) { showEditorPage(elements); return }
  if (globalThis.__DEV__) { trace('SEARCH', 'search_start', { query }) }
  const files = Object.entries(appData.files).map(([name, file]) => [
    name,
    name === appData.currentFile && appData.isModified ? elements.memoEditor.value : file.content
  ])
  // 回调仅由仍有效的请求执行；旧搜索不会重新打开已关闭的结果页。
  requestSearch(files, query, ({ results, total }, fallback) => {
    if (fallback && elements.searchResultsPage.classList.contains('hidden')) {
      showToast('拼音暂不可用，已使用文字匹配', elements)
    }
    if (globalThis.__DEV__) { trace('SEARCH', 'search_done', { query, total, matched: results.length }) }
    showSearchResultsPage(results, elements)
  })
}

export const files = {
  toggleFilePopup,
  closeFilePopup,
  handleDeleteFile,
  handleNewFile,
  createNewFile,
  openFile,
  handleRenameFile,
  handleResetFilename,
  handleImportClipboard: function(elements) {
    showToast('准备导入剪贴板内容...', elements)
    if (!navigator.clipboard) { showToast('您的浏览器不支持剪贴板功能', elements); return }
    navigator.clipboard.readText().then(text => {
      if (!text.trim()) { showToast('剪切板为空', elements); return }
      const firstLine = text.split('\n')[0].trim()
      let fileNamePreview = sanitizeFileName(firstLine)
      if (!fileNamePreview || fileNamePreview.length < 2) { fileNamePreview = '新备忘录' }
      if (confirm('是否使用剪切板内容创建新文件？')) { doImportClipboard(text, elements) }
    }).catch(err => {
      console.error('无法读取剪切板:', err)
      if (err.name === 'NotAllowedError') { showToast('需要权限才能访问剪贴板，请确保应用在安全环境中运行', elements) } else { showToast('读取剪切板失败，请重试或手动粘贴内容', elements) }
    })
  },
  handleLoadExample: function(elements) {
    showToast('正在加载示例数据...', elements)
    fetch('示例数据.txt')
      .then(response => {
        if (!response.ok) { throw new Error('网络响应不正常') }
        return response.text()
      })
      .then(text => {
        if (!text.trim()) { showToast('示例数据为空', elements); return }
        doImportExample(text, elements)
      })
      .catch(err => {
        console.error('加载示例数据失败:', err)
        showToast('加载示例数据失败', elements)
      })
  },
  renderFileList
}

function sanitizeFileName(name) {
  return name.replace(/[\\/:*?"<>|]/g, '').trim().substring(0, 50)
}

function doImportExample(text, elements) {
  const timestamp = new Date().getTime()
  let fileName = '示例数据'
  let finalFileName = fileName
  let counter = 1
  while (appData.files[finalFileName]) { finalFileName = `${fileName}${counter}`; counter++ }
  appData.files[finalFileName] = { content: text, lastModified: timestamp }
  saveDataToLocalStorage()
  openFile(finalFileName, elements)
  showToast(`已加载示例文件: ${finalFileName}`, elements)
}

function doImportClipboard(text, elements) {
  const timestamp = new Date().getTime()
  const firstLine = text.split('\n')[0].trim()
  let fileName = sanitizeFileName(firstLine)
  if (!fileName || fileName.length < 2) { fileName = `新备忘录_${timestamp}` }
  let finalFileName = fileName
  let counter = 1
  while (appData.files[finalFileName]) { finalFileName = `${fileName}_${counter}`; counter++ }
  appData.files[finalFileName] = { content: text, lastModified: timestamp }
  saveDataToLocalStorage()
  openFile(finalFileName, elements)
  showToast(`已从剪切板创建新文件: ${finalFileName}`, elements)
}

export const search = {
  restoreSearchLayer,
  warmupSearch,
  performSearch,
  showSearchResultsPage,
  showEditorPage,
  handleSearchInput,
  handleSearchFocus,
  clearSearchInput,
  scrollToAddress
}

export { __test__ }
