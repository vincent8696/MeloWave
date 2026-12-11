/* ============================================================
   MeloWave — Electron 主进程
   职责：窗口管理、文件系统扫描、IPC 桥接、全局快捷键、应用菜单
   遵循最小权限：contextIsolation 开启，nodeIntegration 关闭
   ============================================================ */
const { app, BrowserWindow, ipcMain, dialog, Menu, globalShortcut, shell, Thumbar, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const dataDir = path.join(app.getPath('userData'), 'melowave-data');
const libraryFile = path.join(dataDir, 'library.json');
let mainWindow = null;
let lyricWindow = null;
let miniWindow = null;

const AUDIO_EXT = ['.mp3', '.flac', '.wav', '.ape', '.m4a', '.ogg', '.aac'];
const DEFAULT_SCAN_DIRS = [
  path.join(os.homedir(), 'Music'),
  path.join(os.homedir(), 'Downloads'),
  path.join(os.homedir(), 'Desktop')
];

function ensureDataDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
}

/* ---------------- 窗口 ---------------- */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    title: 'MeloWave',
    icon: path.join(__dirname, '../../build/icon.ico'),
    backgroundColor: '#12131c',
    show: false,
    frame: false, // 自绘标题栏，现代化外观
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (process.env.NODE_ENV === 'development') mainWindow.webContents.openDevTools();
  });

  // 任务栏缩略图控制
  mainWindow.on('show', () => setupThumbar());

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (lyricWindow) { lyricWindow.close(); lyricWindow = null; }
    if (miniWindow) { miniWindow.close(); miniWindow = null; }
  });
}

function setupThumbar() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const ico = path.join(__dirname, '../../assets/logo-32.png');
  const hasIco = fs.existsSync(ico);
  const btns = [
    { tooltip: '上一首', icon: hasIco ? ico : path.join(__dirname, '../../build/icon.png'), click: () => send('player:prev') },
    { tooltip: '播放/暂停', icon: hasIco ? ico : path.join(__dirname, '../../build/icon.png'), click: () => send('player:toggle') },
    { tooltip: '下一首', icon: hasIco ? ico : path.join(__dirname, '../../build/icon.png'), click: () => send('player:next') }
  ];
  try { mainWindow.setThumbarButtons(btns); } catch (e) { /* 某些系统不支持 */ }
}

function send(channel, data) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, data);
}

/* ---------------- 悬浮歌词窗 ---------------- */
function createLyricWindow() {
  if (lyricWindow && !lyricWindow.isDestroyed()) { lyricWindow.focus(); return; }
  lyricWindow = new BrowserWindow({
    width: 620, height: 180,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    icon: path.join(__dirname, '../../build/icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false
    }
  });
  lyricWindow.loadFile(path.join(__dirname, '../renderer/lyric-float.html'));
  lyricWindow.setIgnoreMouseEvents(false);
  // 让主窗关闭时一起关
  lyricWindow.on('closed', () => { lyricWindow = null; send('lyric:window-closed'); });
}

/* ---------------- 迷你播放器 ---------------- */
function createMiniWindow() {
  if (miniWindow && !miniWindow.isDestroyed()) { miniWindow.focus(); return; }
  miniWindow = new BrowserWindow({
    width: 300, height: 96,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    icon: path.join(__dirname, '../../build/icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false
    }
  });
  miniWindow.loadFile(path.join(__dirname, '../renderer/mini.html'));
  miniWindow.on('closed', () => { miniWindow = null; send('mini:window-closed'); });
}

/* ---------------- 本地音乐扫描 ---------------- */
function walkDir(dir, results, depth) {
  if (depth > 6) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch (e) { return; }
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name.startsWith('.') || ent.name === 'node_modules') continue;
      walkDir(full, results, depth + 1);
    } else if (ent.isFile()) {
      const ext = path.extname(ent.name).toLowerCase();
      if (AUDIO_EXT.includes(ext)) {
        try {
          const st = fs.statSync(full);
          results.push({
            path: full,
            name: ent.name,
            title: ent.name.replace(/\.[^.]+$/, ''),
            size: st.size,
            mtime: st.mtimeMs
          });
        } catch (e) { /* 跳过不可读文件 */ }
      }
    }
  }
}

function scanDirs(dirs) {
  const found = [];
  const seen = new Set();
  for (const dir of dirs) {
    if (!dir || !fs.existsSync(dir)) continue;
    walkDir(dir, found, 0);
  }
  // 去重（同一 realpath）
  const unique = found.filter(f => {
    let rp;
    try { rp = fs.realpathSync(f.path); } catch (e) { rp = f.path; }
    if (seen.has(rp)) return false;
    seen.add(rp); f.realpath = rp; return true;
  });
  return unique;
}

/* ---------------- 库文件读写 ---------------- */
function readLibrary() {
  ensureDataDir();
  if (!fs.existsSync(libraryFile)) return { tracks: [], playlists: [], favorites: [], recent: [], settings: {} };
  try { return JSON.parse(fs.readFileSync(libraryFile, 'utf8')); }
  catch (e) { return { tracks: [], playlists: [], favorites: [], recent: [], settings: {} }; }
}
function writeLibrary(data) {
  ensureDataDir();
  fs.writeFileSync(libraryFile, JSON.stringify(data, null, 2), 'utf8');
}

/* ---------------- IPC ---------------- */
function registerIPC() {
  ipcMain.handle('app:version', () => app.getVersion());
  ipcMain.handle('app:paths', () => ({ dataDir, libraryFile }));

  ipcMain.handle('dialog:open-folder', async () => {
    const r = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'multiSelections'],
      title: '选择音乐文件夹'
    });
    return r.canceled ? [] : r.filePaths;
  });
  ipcMain.handle('dialog:open-files', async () => {
    const r = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '音频文件', extensions: ['mp3', 'flac', 'wav', 'ape', 'm4a', 'ogg', 'aac'] }],
      title: '选择音乐文件'
    });
    return r.canceled ? [] : r.filePaths;
  });

  ipcMain.handle('scan:dirs', async (e, dirs) => {
    const list = scanDirs(dirs && dirs.length ? dirs : DEFAULT_SCAN_DIRS.filter(d => fs.existsSync(d)));
    return list;
  });

  ipcMain.handle('library:read', () => readLibrary());
  ipcMain.handle('library:write', (e, data) => { writeLibrary(data); return true; });

  ipcMain.handle('file:exists', (e, p) => fs.existsSync(p));
  ipcMain.handle('file:open-folder', (e, p) => { shell.showItemInFolder(p); return true; });

  // 读取音频元数据（异步，交给渲染层批量调用）
  ipcMain.handle('meta:read', async (e, filePath) => {
    try {
      const mm = require('music-metadata');
      const md = await mm.parseFile(filePath, { duration: true });
      const common = md.common || {};
      return {
        title: common.title || null,
        artist: (common.artist || (common.artists && common.artists[0])) || null,
        album: common.album || null,
        year: common.year || null,
        genre: (common.genre && common.genre[0]) || null,
        track: common.track && common.track.no || null,
        duration: md.format && md.format.duration || 0,
        bitrate: md.format && md.format.bitrate || 0,
        sampleRate: md.format && md.format.sampleRate || 0
      };
    } catch (err) { return { error: err.message }; }
  });

  // 悬浮歌词窗
  ipcMain.on('lyric:update', (e, payload) => {
    if (lyricWindow && !lyricWindow.isDestroyed()) lyricWindow.webContents.send('lyric:data', payload);
  });
  ipcMain.on('lyric:show', () => createLyricWindow());
  ipcMain.on('lyric:hide', () => { if (lyricWindow) { lyricWindow.close(); } });
  ipcMain.on('lyric:close-self', () => { if (lyricWindow) lyricWindow.close(); });

  // 迷你播放器
  ipcMain.on('mini:show', () => createMiniWindow());
  ipcMain.on('mini:hide', () => { if (miniWindow) miniWindow.close(); });
  ipcMain.on('mini:close-self', () => { if (miniWindow) miniWindow.close(); });
  ipcMain.on('mini:cmd', (e, cmd) => send('player:' + cmd));
  ipcMain.on('mini:state', (e, state) => {
    if (miniWindow && !miniWindow.isDestroyed()) miniWindow.webContents.send('mini:data', state);
  });

  // 窗口控制（自绘标题栏）
  ipcMain.on('win:minimize', () => mainWindow && mainWindow.minimize());
  ipcMain.on('win:maximize', () => {
    if (!mainWindow) return;
    mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
  });
  ipcMain.on('win:close', () => mainWindow && mainWindow.close());

  // 休息计时防睡眠（播放时可选用）
  let blockerId = null;
  ipcMain.on('power:keep', (e, on) => {
    if (on && blockerId === null) blockerId = powerSaveBlocker.start('prevent-display-sleep');
    else if (!on && blockerId !== null) { powerSaveBlocker.stop(blockerId); blockerId = null; }
  });

  ipcMain.on('shell:open-external', (e, url) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
  });
}

/* ---------------- 全局快捷键 ---------------- */
function registerShortcuts() {
  const map = [
    ['MediaPlayPause', 'player:toggle'],
    ['MediaNextTrack', 'player:next'],
    ['MediaPrevTrack', 'player:prev'],
    ['CommandOrControl+Alt+M', 'player:mute'],
    ['CommandOrControl+Alt+L', 'lyric:toggle']
  ];
  map.forEach(([accel, evt]) => {
    try {
      globalShortcut.register(accel, () => {
        if (evt === 'lyric:toggle') send('lyric:toggle');
        else send(evt);
      });
    } catch (e) { /* 快捷键被占用则跳过 */ }
  });
}

/* ---------------- 菜单 ---------------- */
function buildMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        { label: '导入音乐文件', accelerator: 'CmdOrCtrl+O', click: () => send('menu:import-files') },
        { label: '扫描音乐文件夹', accelerator: 'CmdOrCtrl+Shift+O', click: () => send('menu:scan-folder') },
        { type: 'separator' },
        { label: '退出', accelerator: 'CmdOrCtrl+Q', role: 'quit' }
      ]
    },
    {
      label: '播放',
      submenu: [
        { label: '播放/暂停', accelerator: 'Space', click: () => send('player:toggle') },
        { label: '下一首', accelerator: 'CmdOrCtrl+Right', click: () => send('player:next') },
        { label: '上一首', accelerator: 'CmdOrCtrl+Left', click: () => send('player:prev') }
      ]
    },
    {
      label: '视图',
      submenu: [
        { label: '重载界面', accelerator: 'CmdOrCtrl+R', click: () => mainWindow && mainWindow.reload() },
        { label: '开发者工具', accelerator: 'F12', click: () => mainWindow && mainWindow.webContents.toggleDevTools() }
      ]
    },
    {
      label: '帮助',
      submenu: [
        { label: '关于 MeloWave', click: () => send('menu:about') },
        { label: '开源许可', click: () => send('menu:license') }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ---------------- 生命周期 ---------------- */
app.whenReady().then(() => {
  ensureDataDir();
  registerIPC();
  buildMenu();
  createWindow();
  registerShortcuts();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => globalShortcut.unregisterAll());

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
