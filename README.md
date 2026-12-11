<p align="center">
  <img src="assets/logo-256.png" width="96" alt="MeloWave logo">
</p>

<h1 align="center">MeloWave</h1>

<p align="center">
  现代化桌面音乐播放器 · 本地优先 · 原创项目<br>
  Windows Desktop · Electron · 本地曲库 / 逐字歌词 / 10 段均衡器 / 歌单管理
</p>

---

## 关于

MeloWave 是一款**参考酷狗音乐成熟交互体验**、但完全原创设计的 Windows 桌面音乐播放器。借鉴的是它的信息架构（左侧导航 + 中央内容 + 右侧面板 + 底部播放器），品牌、图标、配色、代码全部原创，加入现代化设计语言。

> **重要**：本项目**不内置任何受版权保护的音乐**。它只是一个播放器框架——你的音乐由你自己导入，只保存在你的电脑上。可选的在线曲库接入 Jamendo 的 CC 授权音乐，并展示作者与授权链接。

## 功能

### ① 音乐首页
- 快速开始引导、最近播放、快捷入口
- 后台扫描目录后自动生成热门 TOP10 与最近添加

### ② 我的音乐
- 扫描本地文件夹，支持 **MP3 / FLAC / WAV / APE / M4A / OGG / AAC**
- 读取 ID3 标签（标题、歌手、专辑、比特率、时长）
- 按歌曲 / 歌手 / 专辑分类浏览、搜索

### ③ 歌词系统
- LRC 解析，**逐行滚动 + 逐字高亮**（增强 LRC）
- 同名 `.lrc` 文件自动加载，也可手动导入
- 歌词翻译显示开关、**桌面悬浮歌词**（置顶半透明窗）

### ④ 音效系统
- **10 段均衡器**（31Hz–16kHz）
- 预设：平坦 / 重低音 / 人声 / 摇滚 / 流行 / 古典 / 爵士 / 电子
- 音量增强、淡入淡出、频谱可视化（Web Audio API，无原生依赖）

### ⑤ 歌单系统
- 创建 / 重命名 / 删除歌单
- 我喜欢、最近播放、播放队列
- 列表循环 / 单曲循环 / 随机播放

### ⑥ 桌面播放
- 迷你播放器、任务栏缩略图控制
- 全局快捷键（媒体键 + Ctrl+Alt+M/L）
- 定时关闭、防休眠、深浅主题

## 技术栈

| 层 | 技术 |
|---|---|
| 桌面框架 | Electron 25 |
| 打包 | electron-builder（NSIS 安装包 + 便携版） |
| 元数据 | music-metadata（纯 JS，无需 VS 编译工具） |
| 音频处理 | Web Audio API（BiquadFilter / AnalyserNode / GainNode） |
| 前端 | 原生 HTML/CSS/JS（零构建步骤） |
| 数据存储 | 本地 JSON（用户数据目录）+ localStorage |

## 开发

```bash
# 安装依赖
npm install

# 启动开发模式
npm start

# 打包 Windows 安装包（NSIS + 便携版）
npm run build:win
```

产物在 `dist/` 目录：
- `MeloWave-<版本>-setup-x64.exe` — 安装版
- `MeloWave-<版本>-portable.exe` — 便携版（免安装）
- `latest.yml` — 自动更新元数据

## 推送到 GitHub

双击 `推送到GitHub.bat`，粘贴一个带 `repo` 权限的 Personal Access Token 即可。脚本会自动创建 `MeloWave` 仓库（若不存在）并推送全部源码，完成后清除远程地址中的 token。token 获取：https://github.com/settings/tokens/new

也可用命令行：`python 推送到GitHub.py <token>`

## 在线曲库（可选，合规）

在线曲库默认关闭。启用步骤：
1. 到 [Jamendo 开发者后台](https://devportal.jamendo.com/) 免费注册
2. 创建应用，获取 `client_id`
3. 在 MeloWave「设置」中填入并保存

Jamendo 对个人/非商用免费（约 3.5 万次请求/月）。每首曲目展示作者与 CC 授权链接，请遵守具体授权条款。

## 隐私

- 无账号、无遥测、不上传你的音乐
- 曲库数据存于 `%APPDATA%/melowave-data/library.json`
- 播放器可完全离线使用

## 版本与升级

- 版本号遵循语义化版本（SemVer）：`主版本.次版本.修订号`
- `package.json` 中 `build.publish` 配置了 GitHub Releases
- 新版本发布流程：
  1. 更新 `package.json` 的 `version`
  2. `npm run build:win` 生成安装包
  3. 在 GitHub 创建 Release，上传安装包
  4. electron-updater 可检测 GitHub Releases 更新（需在 packaged 环境启用）

## 许可

MIT © Vincent. 详见 [LICENSE](LICENSE)。
