# Nuvio Ultra HD (1080P / 4K) 插件库

专为 **Nuvio** 流媒体播放器打造的高清视频源聚合插件。

本插件深度筛选了主流视频源站及 [Nuvio 社区插件库](https://nuvio-plugin-library.vercel.app/)，**严格剔除所有低于 1080P 的低画质视频源**，并具备全自动多维去重引擎，只提供 1080P、1440P 与 4K (2160P) 超清极速流媒体。

---

## 🚀 在 Nuvio 中快速安装

1. 打开 **Nuvio** 客户端（支持 Android TV、WebOS、Tizen、Desktop、Mobile）。
2. 进入 **Settings (设置)** -> **Plugins (插件管理)**。
3. 添加本仓库地址：
   ```text
   https://raw.githubusercontent.com/kanpianer/Nuvio/main
   ```
4. 刷新插件列表，启用 **🌟 HD Master (全网 1080P/4K 聚合)** 即可立即使用。

---

## ✨ 核心特性

- **严格 1080P+ 画质准入**：自动拦截丢弃 720P、480P、360P、CAM 等一切低画质源。
- **全网智能去重**：清除相同视频 URL 与相同存储文件的冗余源。
- **画质降序排列**：自动将 4K (2160P) 与 1080P 高速流排在最前。
- **高可用直连源聚合**：
  - **VidRock (Orion / Luna)**：1920x1080 原画 HLS 直链，秒开播放。
  - **Castle**：极速 CDN 1080P 认证多音轨流。
  - **4KHDHub**：精选 Cloudflare R2 及 HubCloud 10Gbps 4K/1080P 直链。
  - **StreamFlix**：Wasabi S3 1080P 高清源。
  - **PPnix**：IPFS/HLS 1080P 高清电影与剧集流，附带中英外挂字幕。
  - **ChirmyRam (七米蓝仓库)**：Alist OneDrive 1080P/4K 高码率 MKV/MP4 直链。
  - **Fli.cx**：Dedicated 4K 主线及 Vega / Sirius / Aldebaran / Rigel / Altair / Spica / Arcturus 高清线路与 VTT 外挂字幕。
  - **LeMovie**：内置 Vumeto (Astra / Orion) 1080P/4K HLS 与 MP4 直链。
  - **CNO (Sky)**：`beta.cno.to` 1080P 高清动画剧集与剧场版 HLS 多音轨多字幕流。
- **完全兼容官方标准**：遵循 React Native (Hermes) 执行规范，使用 esbuild 自动转译编译。

---

## 🛠 本地开发与构建

```bash
# 1. 安装依赖
npm install

# 2. 编译 Nuvio 插件 (生成 ES2016 规范的 Hermes 兼容单文件)
npm run build

# 3. 导出 Stremio Addons 静态 JSON 清单到 stremio/manifests/
npm run stremio:export

# 4. 启动本地 Stremio Addon HTTP 服务 (默认端口 7000)
npm run stremio

# 5. 运行 Nuvio / Stremio 自动化端到端测试
npm test
npm run test:stremio
```

---

## 🧩 Stremio Addons JSON 格式说明

仓库现已内置 **Stremio Addon 协议兼容层**（同时完整保留原生 Nuvio 插件兼容）：

- **静态 JSON 清单**：位于 [stremio/manifests/](stremio/manifests/)
  - `stremio/manifests/manifest.json`：默认聚合插件（HD Master）的标准 Stremio `manifest.json`
  - `stremio/manifests/<id>.manifest.json`：10 个独立/聚合插件各自对应的 Stremio `manifest.json`
  - `stremio/manifests/addons.json`：全部插件清单的 JSON 索引汇总
- **HTTP JSON 接口**（本地 `http://127.0.0.1:7000` 或直接部署本仓库到 **Vercel**）：
  - `GET /manifest.json`：HD Master 聚合 Addon 清单 JSON
  - `GET /stream/{movie|series}/{id}.json`：返回标准 `{ "streams": [...] }` JSON（支持 IMDb `tt...` 与 `tmdb:...` ID，自动转换 `proxyHeaders`、`notWebReady` 与 `subtitles`）
  - `GET /{providerId}/manifest.json` 与 `GET /{providerId}/stream/{type}/{id}.json`：按单源访问（如 `flicx_hd`、`lemovie_hd`、`cno_hd` 等）
  - `GET /addons.json`：返回所有可用 Stremio Addons 的索引 JSON

---

## 📄 许可证

GPL-3.0 License
