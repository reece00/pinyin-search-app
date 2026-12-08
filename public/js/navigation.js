// 正文是基础页面。搜索、文件弹窗和更多菜单只占用一层临时历史。
const historyKey = 'pinyinLayer';
let active = null;
let historyBackPending = false;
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

function dismissActive() {
  const layer = active;
  active = null;
  if (layer) layers[layer].dismiss();
}

export function layerOpened(layer) {
  if (active !== layer) {
    dismissActive();
    active = layer;
  }
  syncEntry();
}

export function layerClosed(layer) {
  if (active !== layer) return;
  active = null;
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
    dismissActive();
    if (next && (!Object.hasOwn(layers, next) || layers[next].restore() === false)) {
      // 刷新后搜索词已不在内存里，不恢复空的搜索层。
      popEntry();
    }
  });

  document.addEventListener('keydown', event => {
    // 原生文件弹窗自行处理 Esc 和平台关闭请求。
    if (event.key !== 'Escape' || !active || active === 'files' || event.defaultPrevented) return;
    if (event.target instanceof HTMLSelectElement) return;
    event.preventDefault();
    dismissActive();
    popEntry();
  });

  // 重新加载总是从正文开始。
  popEntry();
}
