/* MeloWave — preload 安全桥接
 * contextIsolation 下，只暴露白名单 API 给渲染层
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('melo', {
  // --- app ---
  version: () => ipcRenderer.invoke('app:version'),
  paths: () => ipcRenderer.invoke('app:paths'),

  // --- dialogs / fs ---
  openFolder: () => ipcRenderer.invoke('dialog:open-folder'),
  openFiles: () => ipcRenderer.invoke('dialog:open-files'),
  scanDirs: (dirs) => ipcRenderer.invoke('scan:dirs', dirs),
  readLibrary: () => ipcRenderer.invoke('library:read'),
  writeLibrary: (data) => ipcRenderer.invoke('library:write', data),
  fileExists: (p) => ipcRenderer.invoke('file:exists', p),
  openInFolder: (p) => ipcRenderer.invoke('file:open-folder', p),
  readMeta: (p) => ipcRenderer.invoke('meta:read', p),
  openExternal: (url) => ipcRenderer.send('shell:open-external', url),

  // --- window controls ---
  winMinimize: () => ipcRenderer.send('win:minimize'),
  winMaximize: () => ipcRenderer.send('win:maximize'),
  winClose: () => ipcRenderer.send('win:close'),

  // --- lyric float ---
  lyricShow: () => ipcRenderer.send('lyric:show'),
  lyricHide: () => ipcRenderer.send('lyric:hide'),
  lyricUpdate: (payload) => ipcRenderer.send('lyric:update', payload),
  onLyricData: (cb) => ipcRenderer.on('lyric:data', (e, d) => cb(d)),
  lyricCloseSelf: () => ipcRenderer.send('lyric:close-self'),
  onLyricToggle: (cb) => ipcRenderer.on('lyric:toggle', () => cb()),
  onLyricWindowClosed: (cb) => ipcRenderer.on('lyric:window-closed', () => cb()),

  // --- mini player ---
  miniShow: () => ipcRenderer.send('mini:show'),
  miniHide: () => ipcRenderer.send('mini:hide'),
  miniCmd: (cmd) => ipcRenderer.send('mini:cmd', cmd),
  miniState: (state) => ipcRenderer.send('mini:state', state),
  onMiniData: (cb) => ipcRenderer.on('mini:data', (e, d) => cb(d)),
  miniCloseSelf: () => ipcRenderer.send('mini:close-self'),
  onMiniWindowClosed: (cb) => ipcRenderer.on('mini:window-closed', () => cb()),

  // --- power ---
  powerKeep: (on) => ipcRenderer.send('power:keep', on),

  // --- main <- host events ---
  onPlayerCmd: (cb) => {
    ['player:toggle', 'player:next', 'player:prev', 'player:mute'].forEach(ch =>
      ipcRenderer.on(ch, () => cb(ch.replace('player:', ''))));
  },
  onMenuImportFiles: (cb) => ipcRenderer.on('menu:import-files', () => cb()),
  onMenuScanFolder: (cb) => ipcRenderer.on('menu:scan-folder', () => cb()),
  onAbout: (cb) => ipcRenderer.on('menu:about', () => cb()),
  onLicense: (cb) => ipcRenderer.on('menu:license', () => cb())
});
