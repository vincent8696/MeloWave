/* MeloWave — 通用工具 */
(function (g) {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + String(s).padStart(2, '0');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  // 根据曲名生成稳定的渐变色（用作无封面占位）
  function hashColor(str) {
    let h = 0;
    for (let i = 0; i < String(str).length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    const hue = Math.abs(h) % 360;
    return `linear-gradient(135deg,hsl(${hue},65%,55%),hsl(${(hue + 50) % 360},70%,45%))`;
  }
  // 从文件名提取歌手 - 歌名
  function parseName(name) {
    let base = String(name).replace(/\.[^.]+$/, '');
    const m = base.match(/^(.+?)\s*[-–—]\s*(.+)$/);
    if (m) return { artist: m[1].trim(), title: m[2].trim() };
    return { artist: '未知歌手', title: base.trim() };
  }
  function debounce(fn, ms) {
    let t;
    return function () { clearTimeout(t); const a = arguments, self = this; t = setTimeout(() => fn.apply(self, a), ms); };
  }
  let toastTimer;
  function toast(msg) {
    const el = $('#toast'); if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }
  function fileURL(p) {
    // 本地绝对路径 -> file:// URL（Electron 渲染进程允许加载）
    return 'file:///' + String(p).replace(/\\/g, '/').replace(/^\/+/, '');
  }

  g.U = { $, $$, fmtTime, esc, hashColor, parseName, debounce, toast, fileURL };
})(window);
