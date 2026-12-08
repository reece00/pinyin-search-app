# 第三方来源记录

本文件记录**手工随仓库分发**的第三方代码和资源。通过 npm 安装的依赖及其精确版本、下载源和校验值，以 [package-lock.json](package-lock.json) 为准，不在这里重复维护。

## 代码

### pinyin-pro · 3.29.5

- **上游：** [zh-lx/pinyin-pro](https://github.com/zh-lx/pinyin-pro)，[npm 3.29.5](https://www.npmjs.com/package/pinyin-pro/v/3.29.5)
- **仓库文件：** [pinyin-pro-3.29.5.js](public/js/vendor/pinyin-pro-3.29.5.js) 是官方 npm 包的 `package/dist/index.js`，逐字节一致，未修改。
- **用途：** 拼音首字母检索，仅在 [搜索 Worker](public/js/search-worker.js) 内加载。
- **许可证：** MIT；见 [对应版本的 LICENSE](public/js/vendor/pinyin-pro.LICENSE)。
- **npm 包校验值（SHA-512）：** `sha512-Fk5YoRmtdHqJWqAuzYVG/NzvzeCbaG+ZEwbY6Nbps3QAIrvQQEtcm49frcyCM8i2b5najnzPDtYqrHRYTTiuwQ==`
- **历史：** 原 `public/js/pinyin-pro-mod.js` 对应 [3.28.0](https://www.npmjs.com/package/pinyin-pro/v/3.28.0) 的 `dist/index.mjs`，统一换行后完全一致。新版换用同一项目的压缩浏览器包。

### Pretext · 1.0.0

- **上游：** [chenglou/pretext](https://github.com/chenglou/pretext)，[npm 1.0.0](https://www.npmjs.com/package/@chenglou/pretext/v/1.0.0)
- **仓库文件：** [public/js/pretext/](public/js/pretext/) 下 13 个 JavaScript 文件（含 `generated/`），对应 npm 包 `package/dist/` 下的全部 `.js` 文件，逐字节一致，未修改。
- **用途：** 点搜索结果时，估算原生文本框中目标所在的滚动位置；不负责编辑器排版。
- **许可证：** MIT；见 [对应版本的 LICENSE](public/js/pretext/LICENSE)。
- **npm 包校验值（SHA-512）：** `sha512-BxKiDMxWJhyzL8asvcgg3T9YnUU7OUFsKO8oRaR2SYAPX4Sh2wM9gqTBjrBaZ4fnl84cEQ8czC0Q1M83z3chsA==`

### workbox-window · 7.4.1

- **上游：** [GoogleChrome/workbox](https://github.com/GoogleChrome/workbox)，[npm 7.4.1](https://www.npmjs.com/package/workbox-window/v/7.4.1)
- **仓库文件：** [workbox-window.prod.mjs](public/js/vendor/workbox-window.prod.mjs) 对应 npm 包的 `package/build/workbox-window.prod.mjs`，逐字节一致，未修改。
- **用途：** PWA Service Worker 注册与更新生命周期管理，仅在 [pwa-helper.js](public/js/pwa-helper.js) 内加载。
- **许可证：** MIT；见 [对应版本的 LICENSE](public/js/vendor/workbox-window.LICENSE)。
- **npm 包校验值（SHA-512）：** `sha512-notZDH2u8VXaqyuD7xaqIfEFi6SRM4SUSd7ewe9PDsVqADuepxX2ZMY3uvuZGxzY5ZOsGC/vD3A/3smFtJt4/A==`

### Workbox 内联运行时模板 · 7.4.0

- **上游：** [GoogleChrome/workbox](https://github.com/GoogleChrome/workbox)，[workbox-build 7.4.0](https://www.npmjs.com/package/workbox-build/v/7.4.0)
- **仓库文件：** [sw-template.js](scripts/sw-template.js) 由官方 `workbox-build`（内含 `workbox-core`、`workbox-routing`、`workbox-precaching` 7.4.0）生成的内联运行时提取，仅将预缓存数组替换为 `__PRECACHE_MANIFEST__` 占位符并移除 sourcemap 注释。
- **用途：** 构建期由 [build-sw.mjs](scripts/build-sw.mjs) 注入文件 MD5 清单后生成 [service-worker.js](public/service-worker.js)。
- **许可证：** MIT；见 [workbox-window.LICENSE](public/js/vendor/workbox-window.LICENSE)（同源 Workbox 仓库）。
- **npm 包校验值（SHA-512）：** `sha512-Ntk1pWb0caOFIvwz/hfgrov/OJ45wPEhI5PbTywQcYjyZiVhT3UrwwUPl6TRYbTm4moaFYithYnl1lvZ8UjxcA==`

## 字体

- [汉字拼音体.woff2](public/汉字拼音体.woff2)，字体内部名称 `Hanzi-Pinyin-Font`。同名候选 [parlr/hanzi-pinyin-font](https://github.com/parlr/hanzi-pinyin-font) 的 [现存 WOFF2 文件](https://github.com/parlr/hanzi-pinyin-font/blob/f1d81c871036fac348fbac5cf33f52ce5b721ae9/Hanzi-Pinyin-Font.top.woff2) 与本地文件校验值不同，来源版本和再分发许可待核对。
- SHA-256：`dd45c5c42a1e0382356611f4de4faded9be485e2db5b0eed62bf132e09d1c79f`。

## 以后怎么更新

新引入或更新手工资源时，同一次提交记录：**上游链接、固定版本或提交号、来源包内路径、项目内路径、许可证和本地改动**。优先用官方发布包并核对校验值，保留该版本的原始许可证。找不到来源或版权信息就标「待核对」，不猜版本或授权。
