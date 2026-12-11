/* MeloWave — 数据层（经 preload 落到主进程 JSON 文件）
   结构：{ tracks:[], playlists:[], favorites:[], recent:[], settings:{} }
*/
(function (g) {
  'use strict';
  const LS_THEME = 'melowave_theme';
  let db = { tracks: [], playlists: [], favorites: [], recent: [], settings: {} };
  let dirty = false;

  async function load() {
    try {
      const data = await window.melo.readLibrary();
      db = Object.assign({ tracks: [], playlists: [], favorites: [], recent: [], settings: {} }, data || {});
    } catch (e) { console.warn('load library failed', e); }
    return db;
  }
  function save() {
    // 防抖写盘
    clearTimeout(save._t);
    save._t = setTimeout(async () => {
      try { await window.melo.writeLibrary(db); dirty = false; }
      catch (e) { console.warn('save failed', e); }
    }, 300);
    dirty = true;
  }
  function flush() {
    if (!dirty) return Promise.resolve();
    return window.melo.writeLibrary(db);
  }

  function getDB() { return db; }
  function tracks() { return db.tracks; }
  function findTrack(id) { return db.tracks.find(t => t.id === id) || null; }

  function addTracks(list) {
    const ids = new Set(db.tracks.map(t => t.id));
    let added = 0;
    list.forEach(t => {
      if (!ids.has(t.id)) { db.tracks.push(t); ids.add(t.id); added++; }
      else {
        // 更新已有元数据（扫描后补齐）
        const ex = db.tracks.find(x => x.id === t.id);
        if (ex) Object.assign(ex, t, { id: ex.id });
      }
    });
    save(); return added;
  }
  function removeTrack(id) {
    db.tracks = db.tracks.filter(t => t.id !== id);
    db.favorites = db.favorites.filter(x => x !== id);
    db.playlists.forEach(p => p.ids = p.ids.filter(x => x !== id));
    save();
  }

  function settings() {
    return Object.assign({
      theme: 'dark', mode: 'loop', volume: 0.8,
      eqEnabled: false, eqBands: [0,0,0,0,0,0,0,0,0,0], eqPreset: 'flat',
      gapless: true, lyricFloat: false, showTranslation: false, autoScanDirs: []
    }, db.settings);
  }
  function setSettings(patch) { db.settings = Object.assign(settings(), patch); save(); }

  function favorites() { return db.favorites || []; }
  function isFavorite(id) { return (db.favorites || []).includes(id); }
  function toggleFavorite(id) {
    db.favorites = db.favorites || [];
    const i = db.favorites.indexOf(id);
    if (i >= 0) db.favorites.splice(i, 1); else db.favorites.unshift(id);
    save(); return i < 0;
  }

  function playlists() { return db.playlists || []; }
  function createPlaylist(name) {
    const pl = { id: 'pl_' + Date.now(), name, ids: [], createdAt: Date.now() };
    db.playlists = db.playlists || []; db.playlists.push(pl); save(); return pl;
  }
  function renamePlaylist(id, name) {
    const pl = db.playlists.find(p => p.id === id); if (pl) { pl.name = name; save(); }
  }
  function deletePlaylist(id) { db.playlists = db.playlists.filter(p => p.id !== id); save(); }
  function addToPlaylist(plId, trackId) {
    const pl = db.playlists.find(p => p.id === plId);
    if (pl && !pl.ids.includes(trackId)) { pl.ids.push(trackId); save(); return true; }
    return false;
  }
  function removeFromPlaylist(plId, trackId) {
    const pl = db.playlists.find(p => p.id === plId);
    if (pl) { pl.ids = pl.ids.filter(x => x !== trackId); save(); }
  }

  function pushRecent(id) {
    db.recent = (db.recent || []).filter(x => x !== id);
    db.recent.unshift(id);
    db.recent = db.recent.slice(0, 200);
    save();
  }
  function clearRecent() { db.recent = []; save(); }

  // 主题
  function getTheme() { try { return localStorage.getItem(LS_THEME) || settings().theme || 'dark'; } catch (e) { return 'dark'; } }
  function setTheme(t) {
    try { localStorage.setItem(LS_THEME, t); } catch (e) {}
    setSettings({ theme: t });
  }

  g.Store = {
    load, save, flush, getDB, tracks, findTrack, addTracks, removeTrack,
    settings, setSettings, favorites, isFavorite, toggleFavorite,
    playlists, createPlaylist, renamePlaylist, deletePlaylist, addToPlaylist, removeFromPlaylist,
    pushRecent, clearRecent, getTheme, setTheme
  };
})(window);
