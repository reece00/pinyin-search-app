// 正文是基础页面。搜索、文件弹窗和更多菜单只占用一层临时历史。
const historyKey = 'pinyinLayer';
let active = null;
let historyBackPending = false;
let closeWatcher = null;
let layers;

function entryLayer() {
  return window.history.state?.[historyKey];
}

function syncEntry() {
  if (!active || historyBackPending || entryLayer() === active) return;
  const state = { [historyKey]: active };
  if (entryLayer()) window.history.replaceState(state, '');
  else window.history.pushState(state, '');
}

function popEntry() {
  if (!entryLayer() || historyBackPending) return;
  historyBackPending = true;
  window.history.back();
}

function stopWatchingClose() {
  closeWatcher?.destroy();
  closeWatcher = null;
}

function dismissActive() {
  const layer = active;
  active = null;
  stopWatchingClose();
  if (layer) layers[layer].dismiss();
}

function dismissAndPop() {
  dismissActive();
  popEntry();
}

function handleBeforeDismiss() {
  return !!active && layers[active].beforeDismiss?.() === true;
}

function watchNativeClose(layer) {
  // 文件弹窗本身会响应系统返回；其余两层使用同一类原生关闭请求。
  if (layer === 'files' || typeof window.CloseWatcher !== 'function') return;
  const watcher = new window.CloseWatcher();
  closeWatcher = watcher;
  watcher.addEventListener('cancel', event => {
    if (event.cancelable && closeWatcher === watcher && handleBeforeDismiss()) {
      event.preventDefault();
    }
  });
  watcher.addEventListener('close', () => {
    if (active !== layer || closeWatcher !== watcher) return;
    if (handleBeforeDismiss()) {
      // 不可取消的关闭请求仍先收键盘，为下一次返回重建监听。
      stopWatchingClose();
      watchNativeClose(layer);
      return;
    }
    dismissAndPop();
  }, { once: true });
}

export function layerOpened(layer) {
  if (active !== layer) {
    dismissActive();
    active = layer;
    watchNativeClose(layer);
  }
  syncEntry();
}

export function layerClosed(layer) {
  if (active !== layer) return;
  active = null;
  stopWatchingClose();
  popEntry();
}

export function initNavigation(handlers) {
  layers = handlers;

  window.addEventListener('popstate', () => {
    const wasPending = historyBackPending;
    historyBackPending = false;
    if (wasPending && active) {
      // 点关闭后立刻打开另一层时，保留用户刚做的选择。
      syncEntry();
      return;
    }
    const next = entryLayer();
    if (next === active) return;
    if (!next && handleBeforeDismiss()) {
      syncEntry();
      return;
    }
    dismissActive();
    if (next && (!Object.hasOwn(layers, next) || layers[next].restore() === false)) {
      // 刷新后搜索词已不在内存里，不恢复空的搜索层。
      popEntry();
    }
  });

  document.addEventListener('keydown', event => {
    // 不支持 CloseWatcher 的浏览器仍可用 Esc；原生文件弹窗不参与兜底。
    if (event.key !== 'Escape' || !active || active === 'files' || closeWatcher || event.defaultPrevented) return;
    if (event.target instanceof HTMLSelectElement) return;
    event.preventDefault();
    if (!handleBeforeDismiss()) dismissAndPop();
  });

  // 重新加载总是从正文开始。
  popEntry();
}
