/* MeloWave — 应用编排层（完整版） */
(function () {
  'use strict';
  const { $, $$, fmtTime, esc, parseName, debounce, toast, fileURL } = U;
  const audio = $('#audio');

  const state = {
    view: 'home', playlistId: null,
    queue: [], queueIndex: -1, playing: false,
    libTab: 'songs', filter: '', panel: 'lyrics',
    shuffle: false, sleepTimer: null, sleepEnd: 0, sleepMin: 0,
    appVersion: '0.1.0', history: [], historyIdx: -1
  };
  let onlineTracks = {};

  /* ================= 播放核心 ================= */
  const trackById = id => Store.findTrack(id) || onlineTracks[id] || null;
  const currentTrack = () => state.queueIndex >= 0 ? trackById(state.queue[state.queueIndex]) : null;

  function playQueue(ids, index) { state.queue = ids.slice(); state.queueIndex = index; loadAndPlay(); }

  function loadAndPlay() {
    const t = currentTrack(); if (!t) return;
    AudioEngine.init(); AudioEngine.resume();
    audio.src = t.src || fileURL(t.path);
    audio.volume = Store.settings().volume != null ? Store.settings().volume : 0.8;
    AudioEngine.applySettings();
    if (t.source === 'local') Store.pushRecent(t.id);
    audio.play().then(() => { state.playing = true; updateTransport(); updateMini(); })
      .catch(() => { state.playing = false; updateTransport(); });
    if (window.melo) window.melo.powerKeep(true);
    updateTransport(); updateRightPanel(); updateMini(); loadLyricFor(t);
  }

  function togglePlay() {
    if (!currentTrack()) { if (state.queue.length) loadAndPlay(); return; }
    if (audio.paused) {
      AudioEngine.resume();
      audio.play().then(() => { state.playing = true; updateTransport(); updateMini(); }).catch(() => {});
    } else { audio.pause(); state.playing = false; updateTransport(); updateMini(); }
  }

  function nextTrack(auto) {
    if (!state.queue.length) return;
    const mode = Store.settings().mode || 'loop';
    if (mode === 'single' && auto) { audio.currentTime = 0; audio.play().catch(() => {}); return; }
    let n;
    if (state.shuffle || mode === 'shuffle') {
      if (state.queue.length === 1) n = state.queueIndex;
      else { do { n = Math.floor(Math.random() * state.queue.length); } while (n === state.queueIndex); }
    } else {
      n = state.queueIndex + 1;
      if (n >= state.queue.length) {
        if (mode === 'loop') n = 0;
        else { audio.pause(); state.playing = false; updateTransport(); return; }
      }
    }
    state.queueIndex = n; loadAndPlay();
  }

  function prevTrack() {
    if (!state.queue.length) return;
    if (audio.currentTime > 3) { audio.currentTime = 0; return; }
    let n = state.queueIndex - 1; if (n < 0) n = state.queue.length - 1;
    state.queueIndex = n; loadAndPlay();
  }

  /* ================= 歌词 ================= */
  async function loadLyricFor(t) {
    Lyrics.clear();
    if (!t || t.source !== 'local' || !t.path) { updateRightPanel(); pushFloatLyric(); return; }
    const dir = t.path.replace(/\\/g, '/').replace(/\/[^/]+$/, '');
    const base = t.path.replace(/\\/g, '/').split('/').pop().replace(/\.[^.]+$/, '');
    const cands = [`${dir}/${base}.lrc`, `${dir}/${t.title || base}.lrc`, `${dir}/${base}.txt`];
    for (const p of cands) {
      try {
        if (!(await window.melo.fileExists(p))) continue;
        const r = await fetch(fileURL(p));
        if (r.ok) { const text = await r.text(); if (text) { Lyrics.parseLRC(text); break; } }
      } catch (e) { /* 忽略 */ }
    }
    updateRightPanel(); pushFloatLyric();
  }

  function loadLrcFile() {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.lrc,.txt';
    input.onchange = async () => {
      const f = input.files[0]; if (!f) return;
      Lyrics.parseLRC(await f.text()); updateRightPanel(); toast('歌词已加载');
    };
    input.click();
  }

  function highlightLyric() {
    const loc = Lyrics.locate(audio.currentTime); if (!loc) return;
    $$('.lyric-line').forEach((el, i) => el.classList.toggle('active', i === loc.index));
    $$('.lchar').forEach(el => {
      const sibs = Array.from(el.parentNode.children), ci = sibs.indexOf(el);
      el.style.color = (loc.index === +el.dataset.ci && ci <= loc.activeChar) ? 'var(--accent)' : '';
    });
    const active = $('.lyric-line.active');
    if (active && state.panel === 'lyrics') active.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function pushFloatLyric() {
    if (!window.melo) return;
    const t = currentTrack(), loc = Lyrics.locate(audio.currentTime);
    window.melo.lyricUpdate({
      title: t ? (t.title || t.name) : '', artist: t ? (t.artist || '') : '',
      line: loc && loc.line ? loc.line.text : '♫', playing: state.playing
    });
  }

  function toggleFloatWindow() {
    if (!window.melo) return;
    Store.settings().lyricFloat ? window.melo.lyricShow() : window.melo.lyricHide();
  }

  /* ================= 视图 ================= */
  const viewMap = {
    home: () => Views.home(state), library: () => Views.library(state),
    rank: () => Views.rank(state), online: () => Views.online(state),
    favorites: () => Views.favorites(state), recent: () => Views.recentView(state),
    settings: () => Views.settings()
  };

  function render() {
    $$('.nav-item[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === state.view));
    const inner = $('#contentInner');
    inner.innerHTML = state.view === 'playlist' ? Views.playlistView(state) : (viewMap[state.view] || viewMap.home)();
    if (state.view === 'online') loadOnline();
    $('#content').scrollTop = 0;
  }

  function navigate(view, playlistId) {
    if (state.view !== view) { state.history.push({ view: state.view, plId: state.playlistId }); state.historyIdx = state.history.length - 1; }
    state.view = view;
    if (playlistId !== undefined) state.playlistId = playlistId;
    state.filter = ''; $('#searchInput').value = '';
    render();
  }

  function historyGo(dir) {
    state.historyIdx = Math.max(0, Math.min(state.history.length - 1, state.historyIdx + dir));
    const v = state.history[state.historyIdx]; if (v) navigate(v.view, v.plId);
  }

  async function loadOnline() {
    if (!window.Jamendo) return;
    const grid = $('#onlineGrid'); if (!grid) return;
    try {
      const list = await window.Jamendo.discover({ tags: 'chill', limit: 24 });
      list.forEach(t => onlineTracks[t.id] = t);
      grid.innerHTML = list.length ? list.map(onlineCard).join('') :
        '<div style="color:var(--text3);padding:20px">暂无曲目，检查网络或 client_id。</div>';
    } catch (e) { grid.innerHTML = `<div style="color:var(--text3);padding:20px">加载失败：${esc(e.message || '未知错误')}</div>`; }
  }
  const onlineCard = t => `<div class="card" data-play-online="${esc(t.id)}">
      <div class="card-cover" style="background:${U.hashColor(t.title)}">♫</div>
      <div class="card-play">▶</div><div class="card-title">${esc(t.title)}</div>
      <div class="card-sub">${esc(t.artist)} · CC</div></div>`;

  /* ================= 扫描 / 导入 ================= */
  function makeId(path) {
    let h = 0; for (let i = 0; i < path.length; i++) h = ((h << 5) - h + path.charCodeAt(i)) | 0;
    return 'L_' + Math.abs(h).toString(36) + '_' + path.length.toString(36);
  }
  async function pathToTrack(p, mtime) {
    const name = p.split(/[\\/]/).pop();
    const meta = await window.melo.readMeta(p), pn = parseName(name);
    return {
      id: makeId(p), source: 'local', path: p,
      title: (meta && meta.title) || pn.title, artist: (meta && meta.artist) || pn.artist,
      album: (meta && meta.album) || '', duration: (meta && meta.duration) || 0,
      bitrate: (meta && meta.bitrate) || 0, mtime: mtime || Date.now(), cover: ''
    };
  }
  async function scanLibrary() {
    toast('选择要扫描的音乐文件夹…');
    const dirs = await window.melo.openFolder(); if (!dirs || !dirs.length) return;
    toast('扫描中，请稍候…');
    const found = await window.melo.scanDirs(dirs);
    if (!found.length) { toast('未找到音频文件'); return; }
    const list = []; for (const f of found) list.push(await pathToTrack(f.path, f.mtime));
    toast(`扫描完成：发现 ${found.length} 首，新增 ${Store.addTracks(list)} 首`); render();
  }
  async function importFiles() {
    const paths = await window.melo.openFiles(); if (!paths || !paths.length) return;
    const list = []; for (const p of paths) list.push(await pathToTrack(p));
    toast(`导入 ${Store.addTracks(list)} 首`); render();
  }
  async function importPaths(paths) {
    const list = []; for (const p of paths) list.push(await pathToTrack(p));
    toast(`导入 ${Store.addTracks(list)} 首`); render();
  }

  /* ================= 右侧面板 ================= */
  function updateRightPanel() {
    $$('.rp-tab').forEach(t => t.classList.toggle('active', t.dataset.panel === state.panel));
    const body = $('#rpBody'); if (!body) return;
    const t = currentTrack();
    if (state.panel === 'lyrics') {
      body.innerHTML = `<div class="lyric-wrap"><div class="lyric-tools">
          <button class="btn ghost" id="loadLrcBtn">加载 .lrc 歌词</button></div>
        ${Lyrics.lines.length ? Lyrics.renderHTML(Store.settings().showTranslation) :
          Views.placeholder('暂无歌词', '同名 .lrc 文件会自动加载，或点上方按钮手动导入。', '词')}
      </div>`;
      const b = $('#loadLrcBtn'); if (b) b.onclick = loadLrcFile;
      $$('.lyric-line', body).forEach(el => el.addEventListener('click', () => {
        const line = Lyrics.lines[+el.dataset.li];
        if (line && isFinite(audio.duration)) audio.currentTime = line.time;
      }));
      highlightLyric();
    } else if (state.panel === 'info') {
      if (!t) { body.innerHTML = Views.placeholder('暂无播放', '', '♫'); return; }
      const rows = [
        ['标题', t.title || t.name], ['歌手', t.artist || '未知'], ['专辑', t.album || '—'],
        ['时长', fmtTime(audio.duration || t.duration || 0)],
        ['来源', t.source === 'local' ? '本地文件' : '在线曲库 (CC)'],
        ['格式', t.path ? t.path.split('.').pop().toUpperCase() : '流媒体']
      ];
      if (t.bitrate) rows.push(['比特率', Math.round(t.bitrate / 1000) + ' kbps']);
      if (t.path) rows.push(['路径', t.path]);
      body.innerHTML = `<div class="info-cover" style="background:${U.hashColor(t.title || t.name)};display:flex;align-items:center;justify-content:center;font-size:48px;color:rgba(255,255,255,.3)">♫</div>
        ${rows.map(r => `<div class="info-row"><span class="k">${r[0]}</span><span class="v">${esc(r[1])}</span></div>`).join('')}
        ${t.path ? '<div style="margin-top:16px;text-align:center"><button class="btn ghost" id="locateFileBtn">在文件夹中显示</button></div>' : ''}`;
      const lf = $('#locateFileBtn'); if (lf) lf.onclick = () => window.melo.openInFolder(t.path);
    } else {
      const q = state.queue;
      if (!q.length) { body.innerHTML = Views.placeholder('播放队列为空', '', '☰'); return; }
      body.innerHTML = q.map((id, i) => {
        const tr = trackById(id); if (!tr) return '';
        return `<div class="queue-row ${i === state.queueIndex ? 'playing' : ''}" data-qi="${i}">
          <div style="width:36px;height:36px;border-radius:6px;background:${U.hashColor(tr.title || tr.name)};display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.4);flex-shrink:0">♫</div>
          <div class="q1">${esc(tr.title || tr.name)}<div class="q2">${esc(tr.artist || '')}</div></div>
          <button class="qdel" data-qdel="${i}">✕</button></div>`;
      }).join('');
      $$('.queue-row', body).forEach(row => row.addEventListener('click', ev => {
        const d = ev.target.closest('[data-qdel]');
        if (d) {
          const i = +d.dataset.qdel; state.queue.splice(i, 1);
          if (i <= state.queueIndex) state.queueIndex = Math.max(0, state.queueIndex - 1);
          else if (state.queueIndex >= state.queue.length) state.queueIndex = state.queue.length - 1;
          if (!state.queue.length) { audio.pause(); audio.removeAttribute('src'); }
          updateRightPanel(); return;
        }
        state.queueIndex = +row.dataset.qi; loadAndPlay();
      }));
    }
  }

  /* ================= 播放条 ================= */
  function updateTransport() {
    const t = currentTrack();
    $('#btnPlay').textContent = state.playing ? '❚❚' : '▶';
    if (t) {
      $('#pTitle').textContent = t.title || t.name || '未命名';
      $('#pArtist').textContent = (t.artist || '未知歌手') + (t.source === 'local' ? '' : ' · 在线');
      $('#pCover').innerHTML = t.cover
        ? `<img src="${esc(t.cover)}" alt="">`
        : `<div style="width:100%;height:100%;background:${U.hashColor(t.title || t.name)};display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.4);font-size:22px">♫</div>`;
      $('#pLike').classList.toggle('on', Store.isFavorite(t.id));
    } else {
      $('#pTitle').textContent = 'MeloWave'; $('#pArtist').textContent = '准备就绪';
      $('#pCover').innerHTML = '<img src="../../assets/logo-256.png" alt="">';
      $('#pLike').classList.remove('on');
    }
    const s = Store.settings();
    $('#btnMode').classList.toggle('on', s.mode === 'single' || s.mode === 'shuffle');
    $('#btnShuffle').classList.toggle('on', state.shuffle || s.mode === 'shuffle');
    $('#btnEq').classList.toggle('on', s.eqEnabled);
  }
  function updateMini() {
    if (!window.melo) return;
    const t = currentTrack();
    window.melo.miniState({ title: t ? (t.title || t.name) : 'MeloWave', artist: t ? (t.artist || '') : '准备就绪', playing: state.playing });
  }
  function syncFavIcons() {
    $$('[data-act="fav"]').forEach(b => b.textContent = Store.isFavorite(b.dataset.id) ? '♥' : '♡');
    updateTransport();
  }

  /* ================= 均衡器 ================= */
  const EQ_LABEL = { flat:'平坦', bass:'重低音', vocal:'人声', rock:'摇滚', pop:'流行', classical:'古典', jazz:'爵士', electronic:'电子' };
  function openEq() {
    const s = Store.settings(), bands = s.eqBands || AudioEngine.PRESETS.flat;
    $('#eqBody').innerHTML = `
      <div class="eq-presets">${Object.keys(AudioEngine.PRESETS).map(k =>
        `<button class="eq-preset ${k === s.eqPreset ? 'active' : ''}" data-preset="${k}">${EQ_LABEL[k] || k}</button>`).join('')}</div>
      <div class="eq-bands">${AudioEngine.BANDS.map((hz, i) => `<div class="eq-band">
          <div class="band-val" id="bv${i}">${bands[i] > 0 ? '+' : ''}${bands[i]}</div>
          <input type="range" data-band="${i}" min="-12" max="12" step="1" value="${bands[i]}">
          <div class="band-hz">${hz >= 1000 ? (hz/1000) + 'k' : hz}</div></div>`).join('')}</div>
      <div class="eq-foot">
        <div class="eq-switch"><div class="toggle ${s.eqEnabled ? 'on' : ''}" id="eqToggle"></div><span>启用均衡器</span></div>
        <label>音量增强</label><input type="range" id="eqBoost" min="0" max="1" step="0.05" value="${s.volumeBoost || 0}">
      </div>`;
    $('#eqModal').hidden = false;
    $$('#eqBody [data-band]').forEach(sl => sl.addEventListener('input', () => {
      const i = +sl.dataset.band, v = +sl.value, cur = Store.settings().eqBands.slice();
      cur[i] = v; Store.setSettings({ eqBands: cur, eqPreset: 'custom' });
      $('#bv' + i).textContent = (v > 0 ? '+' : '') + v; AudioEngine.setBand(i, v);
      $$('.eq-preset').forEach(b => b.classList.remove('active'));
    }));
    $$('#eqBody [data-preset]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.preset, vals = AudioEngine.PRESETS[k];
      Store.setSettings({ eqPreset: k, eqBands: vals.slice() }); AudioEngine.setPreset(k);
      $$('.eq-preset').forEach(x => x.classList.toggle('active', x === b));
      $$('#eqBody [data-band]').forEach(sl => {
        const v = vals[+sl.dataset.band]; sl.value = v;
        $('#bv' + sl.dataset.band).textContent = (v > 0 ? '+' : '') + v;
      });
    }));
    $('#eqToggle').addEventListener('click', function () {
      const on = !Store.settings().eqEnabled; Store.setSettings({ eqEnabled: on });
      this.classList.toggle('on', on); AudioEngine.setEQEnabled(on); updateTransport();
    });
    $('#eqBoost').addEventListener('input', e => { const v = +e.target.value; Store.setSettings({ volumeBoost: v }); AudioEngine.setBoost(v); });
  }

  /* ================= 其它弹窗 / 工具 ================= */
  function openAbout() {
    $('#aboutBody').innerHTML = `<div style="text-align:center;padding:10px 0 20px">
        <img src="../../assets/logo-256.png" style="width:80px;height:80px;border-radius:18px;margin:0 auto 14px">
        <h2 style="font-size:22px;background:var(--grad);-webkit-background-clip:text;-webkit-text-fill-color:transparent">MeloWave</h2>
        <div style="color:var(--text3);font-size:12px;margin-top:4px">v${state.appVersion} · 原创桌面音乐播放器</div></div>
      <p>本地优先的音乐播放器：本地曲库、逐字歌词、10 段均衡器、歌单与音效可视化。</p>
      <p style="margin-top:10px">本项目<b>不内置任何受版权保护的音乐</b>。在线曲库如启用，来自 Jamendo CC 授权音乐，版权归原作者所有。</p>
      <p style="margin-top:10px">MIT 开源许可 · 作者 Vincent</p>`;
    $('#aboutModal').hidden = false;
  }
  function openSleep() {
    const opts = [[0,'关闭定时'],[15,'15 分钟'],[30,'30 分钟'],[45,'45 分钟'],[60,'60 分钟'],[90,'90 分钟']];
    $('#sleepBody').innerHTML = `<div class="setting-group">${opts.map(([m,l]) =>
      `<div class="setting-row"><span>${l}</span><button class="btn ${state.sleepMin === m ? '' : 'ghost'}" data-min="${m}">选择</button></div>`).join('')}</div>
      <div id="sleepCountdown" style="text-align:center;color:var(--text2);margin-top:10px"></div>`;
    $('#sleepModal').hidden = false; updateSleepUI();
    $$('#sleepBody [data-min]').forEach(b => b.addEventListener('click', () => {
      setSleepTimer(+b.dataset.min); $('#sleepModal').hidden = true;
      toast(+b.dataset.min ? `${b.dataset.min} 分钟后停止播放` : '已关闭定时');
    }));
  }
  function setSleepTimer(min) {
    if (state.sleepTimer) { clearInterval(state.sleepTimer); state.sleepTimer = null; }
    state.sleepMin = min; state.sleepEnd = min ? Date.now() + min * 60000 : 0;
    if (min) state.sleepTimer = setInterval(() => {
      if (Date.now() >= state.sleepEnd) { audio.pause(); state.playing = false; updateTransport(); setSleepTimer(0); toast('定时关闭已触发'); }
      updateSleepUI();
    }, 1000);
  }
  function updateSleepUI() {
    const el = $('#sleepCountdown'); if (!el) return;
    if (!state.sleepEnd) { el.textContent = ''; return; }
    const left = state.sleepEnd - Date.now();
    el.textContent = `将在 ${Math.floor(left/60000)}:${String(Math.floor(left%60000/1000)).padStart(2,'0')} 后停止播放`;
  }
  async function addToPlaylistPrompt(trackId) {
    const pls = Store.playlists();
    if (!pls.length) {
      if (confirm('还没有歌单，先创建一个？')) {
        const n = prompt('歌单名称：', '我的歌单');
        if (n && n.trim()) { const pl = Store.createPlaylist(n.trim()); Store.addToPlaylist(pl.id, trackId); renderPlaylistNav(); toast('已创建并加入歌单'); }
      }
      return;
    }
    const msg = pls.map((p, i) => `${i + 1}. ${p.name}`).join('\n');
    const idx = parseInt(prompt('加入哪个歌单？（输入序号）\n\n' + msg, '1'), 10) - 1;
    if (idx >= 0 && pls[idx]) toast(Store.addToPlaylist(pls[idx].id, trackId) ? `已加入「${pls[idx].name}」` : '已在此歌单');
  }
  async function pickDirs() {
    const dirs = await window.melo.openFolder(); if (!dirs || !dirs.length) return;
    Store.setSettings({ autoScanDirs: dirs }); toast('已设置扫描目录'); render();
  }
  function exportLibrary() {
    const blob = new Blob([JSON.stringify(Store.getDB(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'melowave-library.json'; a.click(); URL.revokeObjectURL(url);
    toast('曲库已导出');
  }
  function renderPlaylistNav() {
    const nav = $('#playlistNav');
    nav.innerHTML = Store.playlists().map(p =>
      `<button class="nav-item" data-pl="${esc(p.id)}"><span class="ni">▦</span>${esc(p.name)}<span style="margin-left:auto;color:var(--text3);font-size:11px">${p.ids.length}</span></button>`).join('');
    $$('[data-pl]', nav).forEach(b => b.addEventListener('click', () => navigate('playlist', b.dataset.pl)));
  }
  function setTheme(t) {
    document.body.classList.toggle('theme-dark', t === 'dark');
    document.body.classList.toggle('theme-light', t === 'light');
    Store.setTheme(t);
  }
  function toggleTheme() {
    const next = document.body.classList.contains('theme-dark') ? 'light' : 'dark';
    setTheme(next); toast(next === 'dark' ? '已切换到深色' : '已切换到浅色');
    if (state.view === 'settings') render();
  }

  /* ================= 中央内容事件 ================= */
  function bindContent() {
    $('#contentInner').addEventListener('click', async e => {
      const libChip = e.target.closest('[data-lib]');
      if (libChip) { state.libTab = libChip.dataset.lib; render(); return; }
      const tag = e.target.closest('[data-tag]');
      if (tag) {
        $$('#onlineTags .chip').forEach(c => c.classList.toggle('active', c === tag));
        try {
          const list = await window.Jamendo.byTag(tag.dataset.tag);
          list.forEach(t => onlineTracks[t.id] = t);
          const grid = $('#onlineGrid'); if (grid) grid.innerHTML = list.map(onlineCard).join('');
        } catch (err) { toast('加载失败'); }
        return;
      }
      const actEl = e.target.closest('[data-act]');
      if (actEl) {
        const act = actEl.dataset.act, id = actEl.dataset.id;
        if (act === 'scan') scanLibrary();
        else if (act === 'import') importFiles();
        else if (act === 'goto-library') navigate('library');
        else if (act === 'goto-rank') navigate('rank');
        else if (act === 'goto-fav') navigate('favorites');
        else if (act === 'goto-settings') navigate('settings');
        else if (act === 'fav') { const on = Store.toggleFavorite(id); toast(on ? '已收藏' : '已取消'); syncFavIcons(); }
        else if (act === 'addpl') addToPlaylistPrompt(id);
        else if (act === 'locate') { const t = trackById(id); if (t && t.path) window.melo.openInFolder(t.path); }
        else if (act === 'clear-recent') { Store.clearRecent(); render(); toast('已清空'); }
        else if (act === 'rename-pl') {
          const pl = Store.playlists().find(p => p.id === id), n = prompt('新名称：', pl.name);
          if (n && n.trim()) { Store.renamePlaylist(id, n.trim()); render(); renderPlaylistNav(); }
        }
        else if (act === 'del-pl') { if (confirm('删除这个歌单？')) { Store.deletePlaylist(id); navigate('home'); renderPlaylistNav(); } }
        else if (act === 'save-key') {
          const v = ($('#jamendoKey') || {}).value || '';
          Store.setSettings({ jamendoKey: v.trim() });
          toast(v.trim() ? '已保存在线曲库密钥' : '已清除密钥');
        }
        else if (act === 'toggle-theme') { toggleTheme(); render(); }
        else if (act === 'toggle-float') { Store.setSettings({ lyricFloat: !Store.settings().lyricFloat }); actEl.classList.toggle('on'); toggleFloatWindow(); }
        else if (act === 'toggle-trans') { Store.setSettings({ showTranslation: !Store.settings().showTranslation }); actEl.classList.toggle('on'); updateRightPanel(); }
        else if (act === 'pick-dirs') pickDirs();
        else if (act === 'export-lib') exportLibrary();
        return;
      }
      const online = e.target.closest('[data-play-online]');
      if (online) {
        const id = online.dataset.playOnline, list = Object.values(onlineTracks);
        playQueue(list.map(t => t.id), list.findIndex(t => t.id === id)); return;
      }
      const row = e.target.closest('[data-play]');
      if (row) {
        const id = row.dataset.play, all = Store.tracks();
        playQueue(all.map(t => t.id), all.findIndex(t => t.id === id));
      }
    });
  }

  /* ================= 全局事件 ================= */
  function bindUI() {
    $$('.nav-item[data-view]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.view)));
    $('#addPlaylist').addEventListener('click', () => {
      const n = prompt('新歌单名称：', '我的歌单 ' + (Store.playlists().length + 1));
      if (n && n.trim()) { Store.createPlaylist(n.trim()); renderPlaylistNav(); toast('歌单已创建'); }
    });
    $('#searchInput').addEventListener('input', debounce(() => {
      state.filter = $('#searchInput').value.trim();
      if (state.view !== 'library' && state.filter) navigate('library'); else render();
    }, 350));

    $('#winMin').addEventListener('click', () => window.melo.winMinimize());
    $('#winMax').addEventListener('click', () => window.melo.winMaximize());
    $('#winClose').addEventListener('click', () => window.melo.winClose());
    $('#themeBtn').addEventListener('click', toggleTheme);
    $('#miniBtn').addEventListener('click', () => { window.melo.miniShow(); toast('已打开迷你播放器'); });
    $('#navBack').addEventListener('click', () => historyGo(-1));
    $('#navFwd').addEventListener('click', () => historyGo(1));

    $('#btnPlay').addEventListener('click', togglePlay);
    $('#btnPrev').addEventListener('click', prevTrack);
    $('#btnNext').addEventListener('click', () => nextTrack(true));
    $('#btnMode').addEventListener('click', () => {
      const order = ['loop', 'single', 'shuffle'], cur = Store.settings().mode || 'loop';
      const mode = order[(order.indexOf(cur) + 1) % order.length];
      Store.setSettings({ mode }); state.shuffle = mode === 'shuffle';
      toast('播放模式：' + ({ loop:'列表循环', single:'单曲循环', shuffle:'随机播放' })[mode]); updateTransport();
    });
    $('#btnShuffle').addEventListener('click', () => { state.shuffle = !state.shuffle; updateTransport(); toast(state.shuffle ? '随机播放已开' : '随机播放已关'); });
    $('#pLike').addEventListener('click', () => { const t = currentTrack(); if (!t) return; const on = Store.toggleFavorite(t.id); toast(on ? '已收藏' : '已取消'); syncFavIcons(); });
    $('#btnMute').addEventListener('click', () => { audio.muted = !audio.muted; toast(audio.muted ? '已静音' : '取消静音'); });
    $('#volume').addEventListener('input', e => { const v = +e.target.value; audio.volume = v; Store.setSettings({ volume: v }); });
    $('#seek').addEventListener('input', e => {
      const pct = +e.target.value / 10;
      if (isFinite(audio.duration)) audio.currentTime = (+e.target.value / 1000) * audio.duration;
      e.target.style.background = `linear-gradient(90deg,var(--accent) ${pct}%,var(--bg-hover) ${pct}%)`;
    });

    $$('.rp-tab').forEach(t => t.addEventListener('click', () => { state.panel = t.dataset.panel; updateRightPanel(); }));
    $('#btnLyric').addEventListener('click', () => {
      const on = !Store.settings().lyricFloat; Store.setSettings({ lyricFloat: on });
      toggleFloatWindow(); toast(on ? '桌面歌词已开启' : '桌面歌词已关闭');
    });
    $('#btnQueue').addEventListener('click', () => { state.panel = 'queue'; updateRightPanel(); });
    $('#btnEq').addEventListener('click', openEq);
    $('#btnSleep').addEventListener('click', openSleep);

    $('#eqClose').addEventListener('click', () => $('#eqModal').hidden = true);
    $('#aboutClose').addEventListener('click', () => $('#aboutModal').hidden = true);
    $('#sleepClose').addEventListener('click', () => $('#sleepModal').hidden = true);
    $$('.modal-mask').forEach(m => m.addEventListener('click', e => { if (e.target === m) m.hidden = true; }));

    audio.addEventListener('timeupdate', () => {
      $('#curTime').textContent = fmtTime(audio.currentTime);
      $('#durTime').textContent = fmtTime(audio.duration || 0);
      if (document.activeElement !== $('#seek')) {
        const pct = audio.duration ? audio.currentTime / audio.duration * 1000 : 0;
        $('#seek').value = pct;
        $('#seek').style.background = `linear-gradient(90deg,var(--accent) ${pct/10}%,var(--bg-hover) ${pct/10}%)`;
      }
      if (state.panel === 'lyrics') highlightLyric();
      pushFloatLyric();
    });
    audio.addEventListener('ended', () => nextTrack(true));
    audio.addEventListener('play', () => { state.playing = true; updateTransport(); updateMini(); });
    audio.addEventListener('pause', () => { state.playing = false; updateTransport(); updateMini(); });
    audio.addEventListener('error', () => toast('音频播放失败，可能是不支持的格式'));

    if (window.melo) {
      window.melo.onPlayerCmd(cmd => {
        if (cmd === 'toggle') togglePlay(); else if (cmd === 'next') nextTrack(true);
        else if (cmd === 'prev') prevTrack(); else if (cmd === 'mute') audio.muted = !audio.muted;
      });
      window.melo.onMenuImportFiles(importFiles);
      window.melo.onMenuScanFolder(scanLibrary);
      window.melo.onAbout(openAbout);
      window.melo.onLicense(openAbout);
      window.melo.onLyricToggle(() => { const on = !Store.settings().lyricFloat; Store.setSettings({ lyricFloat: on }); toggleFloatWindow(); });
      window.melo.onLyricWindowClosed(() => { if (Store.settings().lyricFloat) Store.setSettings({ lyricFloat: false }); });
    }

    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      else if (e.code === 'ArrowRight') audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
      else if (e.code === 'ArrowLeft') audio.currentTime = Math.max(0, audio.currentTime - 5);
    });

    let dragDepth = 0;
    document.addEventListener('dragenter', e => { e.preventDefault(); dragDepth++; $('#dropmask').classList.add('show'); });
    document.addEventListener('dragleave', e => { e.preventDefault(); if (--dragDepth <= 0) { dragDepth = 0; $('#dropmask').classList.remove('show'); } });
    document.addEventListener('dragover', e => e.preventDefault());
    document.addEventListener('drop', e => {
      e.preventDefault(); dragDepth = 0; $('#dropmask').classList.remove('show');
      const paths = Array.from(e.dataTransfer.files).map(f => f.path).filter(Boolean);
      if (paths.length) importPaths(paths);
    });
  }

  /* ================= 初始化 ================= */
  async function init() {
    if (window.melo) state.appVersion = await window.melo.version();
    await Store.load();
    setTheme(Store.getTheme());
    $('#sbVersion').textContent = 'v' + state.appVersion;
    const vol = Store.settings().volume != null ? Store.settings().volume : 0.8;
    $('#volume').value = vol; audio.volume = vol;

    const script = document.createElement('script');
    script.src = 'js/jamendo.js';
    script.onload = () => { window.JamendoTags = window.Jamendo.TAGS; };
    document.head.appendChild(script);

    render(); renderPlaylistNav(); bindContent(); bindUI(); updateTransport(); updateRightPanel();
    if (Store.settings().lyricFloat && window.melo) window.melo.lyricShow();
    window.addEventListener('beforeunload', () => { if (Store.flush) Store.flush(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
