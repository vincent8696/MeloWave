/* MeloWave — 视图渲染（中央内容区 + 右侧面板片段） */
(function (g) {
  'use strict';
  const { esc, fmtTime, hashColor } = U;

  function placeholder(title, sub, glyph) {
    return `<div class="empty" style="text-align:center;padding:70px 20px;color:var(--text3)">
      <div style="font-size:56px;margin-bottom:14px;opacity:.4">${glyph || '♫'}</div>
      <h3 style="color:var(--text2);font-size:16px;margin-bottom:8px">${esc(title)}</h3>
      <p style="font-size:12.5px;line-height:1.7;max-width:460px;margin:0 auto">${sub || ''}</p>
    </div>`;
  }

  /* ---------------- 首页 ---------------- */
  function home(state) {
    const recent = Store.getDB().recent || [];
    const tracks = Store.tracks();
    const map = {};
    tracks.forEach(t => map[t.id] = t);
    const recentTracks = recent.map(id => map[id]).filter(Boolean).slice(0, 8);

    const hero = `<div class="hero">
      <h1>你的音乐，随你而动</h1>
      <p>本地曲库、逐字歌词、10 段均衡器与频谱可视化。所有音乐只属于你，隐私留在本地。</p>
      <div class="hero-row">
        <button class="hero-btn" data-act="scan">▤ 扫描本地音乐</button>
        <button class="hero-btn" data-act="import">＋ 导入歌曲</button>
        <button class="hero-btn" data-act="goto-library">查看我的音乐 →</button>
      </div>
    </div>`;

    let recentSec = '';
    if (recentTracks.length) {
      recentSec = `<div class="section">
        <div class="sec-head"><h2>最近播放</h2><span class="sub">接着上次听</span></div>
        <div class="grid">${recentTracks.slice(0, 6).map(t => albumCard(t)).join('')}</div>
      </div>`;
    }

    const quick = `<div class="section">
      <div class="sec-head"><h2>快速开始</h2></div>
      <div class="grid">
        <div class="card" data-act="scan"><div class="card-cover">▤</div><div class="card-title">扫描音乐文件夹</div><div class="card-sub">自动发现本地歌曲</div></div>
        <div class="card" data-act="import"><div class="card-cover">＋</div><div class="card-title">导入单曲</div><div class="card-sub">MP3/FLAC/WAV/APE</div></div>
        <div class="card" data-act="goto-rank"><div class="card-cover">▥</div><div class="card-title">排行榜</div><div class="card-sub">本地热门歌曲</div></div>
        <div class="card" data-act="goto-fav"><div class="card-cover">♥</div><div class="card-title">我喜欢的</div><div class="card-sub">${Store.favorites().length} 首收藏</div></div>
      </div>
    </div>`;

    const hint = tracks.length ? '' : `<div class="section">${placeholder('曲库还是空的', '点上方「扫描本地音乐」选择你的音乐文件夹，或导入几首歌开始体验。', '♫')}</div>`;
    return hero + recentSec + quick + hint;
  }

  function albumCard(t) {
    const coverHTML = t.cover ? `<img class="card-cover" src="${esc(t.cover)}" alt="">`
      : `<div class="card-cover" style="background:${hashColor(t.title || t.name)}">♫</div>`;
    return `<div class="card" data-play="${esc(t.id)}">
      ${coverHTML}<div class="card-play">▶</div>
      <div class="card-title">${esc(t.title || t.name)}</div>
      <div class="card-sub">${esc(t.artist || '未知歌手')}</div>
    </div>`;
  }

  /* ---------------- 音乐库 ---------------- */
  function library(state) {
    const tracks = Store.tracks();
    const tab = state.libTab || 'songs';
    const q = (state.filter || '').trim().toLowerCase();
    const filtered = q ? tracks.filter(t =>
      (t.title + ' ' + (t.artist || '') + ' ' + (t.album || '')).toLowerCase().includes(q)) : tracks;

    let body = '';
    if (tab === 'songs') {
      body = filtered.length ? trackList(filtered) : placeholder('没有歌曲', q ? '换个关键词试试。' : '扫描或导入音乐后，歌曲会出现在这里。', '▤');
    } else if (tab === 'artists') {
      const groups = groupBy(filtered, t => t.artist || '未知歌手');
      body = Object.keys(groups).length ? `<div class="grid">${Object.keys(groups).sort().map(k =>
        `<div class="card"><div class="card-cover" style="background:${hashColor(k)}">♙</div><div class="card-title">${esc(k)}</div><div class="card-sub">${groups[k].length} 首</div></div>`).join('')}</div>`
        : placeholder('暂无歌手', '', '♙');
    } else if (tab === 'albums') {
      const groups = groupBy(filtered, t => t.album || '未归类专辑');
      body = Object.keys(groups).length ? `<div class="grid">${Object.keys(groups).sort().map(k => {
        const first = groups[k][0];
        return `<div class="card"><div class="card-cover" style="background:${hashColor(k)}">▣</div><div class="card-title">${esc(k)}</div><div class="card-sub">${esc(first.artist || '')} · ${groups[k].length} 首</div></div>`;
      }).join('')}</div>` : placeholder('暂无专辑', '', '▣');
    }

    return `<div class="sec-head">
        <h2>我的音乐</h2><span class="sub">共 ${tracks.length} 首</span>
        <button class="more" data-act="scan">＋ 扫描文件夹</button>
        <button class="more" data-act="import">＋ 导入</button>
      </div>
      <div class="chips">
        <button class="chip ${tab === 'songs' ? 'active' : ''}" data-lib="songs">歌曲</button>
        <button class="chip ${tab === 'artists' ? 'active' : ''}" data-lib="artists">歌手</button>
        <button class="chip ${tab === 'albums' ? 'active' : ''}" data-lib="albums">专辑</button>
      </div>
      ${body}`;
  }

  function groupBy(arr, fn) {
    const m = {};
    arr.forEach(x => { const k = fn(x); (m[k] = m[k] || []).push(x); });
    return m;
  }

  function trackList(list, opts) {
    opts = opts || {};
    return `<div class="track-list">${list.map((t, i) => {
      const playing = opts.currentId && opts.currentId === t.id;
      return `<div class="track-row ${playing ? 'playing' : ''}" data-play="${esc(t.id)}">
        <div class="idx">${playing ? '♪' : i + 1}</div>
        <div class="cover" style="${t.cover ? '' : 'background:' + hashColor(t.title || t.name)}">${t.cover ? `<img src="${esc(t.cover)}" style="width:100%;height:100%;object-fit:cover;border-radius:7px">` : '♫'}</div>
        <div class="main"><div class="t1">${esc(t.title || t.name)}</div><div class="t2">${esc(t.artist || '未知歌手')}${t.album ? ' · ' + esc(t.album) : ''}</div></div>
        <div class="dur">${fmtTime(t.duration)}</div>
        <div class="acts">
          <button data-act="fav" data-id="${esc(t.id)}" title="喜欢">${Store.isFavorite(t.id) ? '♥' : '♡'}</button>
          <button data-act="addpl" data-id="${esc(t.id)}" title="加入歌单">⊕</button>
          <button data-act="locate" data-id="${esc(t.id)}" title="打开文件">⌖</button>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  /* ---------------- 排行榜（基于本地曲库统计） ---------------- */
  function rank(state) {
    const tracks = Store.tracks();
    if (!tracks.length) return `<div class="sec-head"><h2>排行榜</h2></div>` + placeholder('暂无数据', '导入音乐后，根据播放次数生成你的排行榜。', '▥');
    const recent = Store.getDB().recent || [];
    const counts = {};
    recent.forEach(id => counts[id] = (counts[id] || 0) + 1);
    const sorted = tracks.slice().sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0) || b.mtime - a.mtime).slice(0, 20);
    return `<div class="sec-head"><h2>排行榜</h2><span class="sub">按播放热度 · 本地统计</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px">
        <div><h3 style="font-size:14px;margin-bottom:12px;color:var(--text2)">🔥 热门 TOP 10</h3>${trackList(sorted.slice(0, 10), { currentId: state.currentId })}</div>
        <div><h3 style="font-size:14px;margin-bottom:12px;color:var(--text2)">🆕 最近添加</h3>${trackList(tracks.slice().sort((a,b)=>b.mtime-a.mtime).slice(0,10), { currentId: state.currentId })}</div>
      </div>`;
  }

  /* ---------------- 在线曲库（Jamendo CC） ---------------- */
  function online(state) {
    const hasKey = !!(Store.settings().jamendoKey || '').trim();
    if (!hasKey) {
      return `<div class="sec-head"><h2>在线曲库</h2></div>` + placeholder(
        '需要先设置 Jamendo 密钥',
        '在线曲库接入 Jamendo 的 CC 授权音乐（合法免费）。请到设置里填入你免费申请的 client_id。<br>不填也不影响本地音乐播放。',
        '◈') + `<div style="text-align:center"><button class="btn" data-act="goto-settings">去设置</button></div>`;
    }
    return `<div class="sec-head"><h2>在线曲库</h2><span class="sub">Jamendo · CC 授权音乐</span></div>
      <div class="chips" id="onlineTags">${(window.JamendoTags || ['chill','pop','rock','jazz','electronic','ambient']).map((t, i) =>
        `<button class="chip ${i === 0 ? 'active' : ''}" data-tag="${t}">${t}</button>`).join('')}</div>
      <div id="onlineGrid" class="grid"><div style="color:var(--text3)">加载中…</div></div>`;
  }

  /* ---------------- 收藏 / 最近 / 歌单 ---------------- */
  function favorites(state) {
    const map = {}; Store.tracks().forEach(t => map[t.id] = t);
    const list = Store.favorites().map(id => map[id]).filter(Boolean);
    return `<div class="sec-head"><h2>我喜欢的</h2><span class="sub">${list.length} 首</span></div>` +
      (list.length ? trackList(list, { currentId: state.currentId }) : placeholder('还没有收藏', '点歌曲右侧的 ♡ 收藏到这里。', '♥'));
  }
  function recentView(state) {
    const map = {}; Store.tracks().forEach(t => map[t.id] = t);
    const list = (Store.getDB().recent || []).map(id => map[id]).filter(Boolean);
    return `<div class="sec-head"><h2>最近播放</h2><button class="more" data-act="clear-recent">清空</button></div>` +
      (list.length ? trackList(list, { currentId: state.currentId }) : placeholder('暂无记录', '', '◷'));
  }
  function playlistView(state) {
    const pl = Store.playlists().find(p => p.id === state.playlistId);
    if (!pl) return placeholder('歌单不存在', '', '▦');
    const map = {}; Store.tracks().forEach(t => map[t.id] = t);
    const list = pl.ids.map(id => map[id]).filter(Boolean);
    return `<div class="sec-head"><h2>${esc(pl.name)}</h2><span class="sub">${list.length} 首</span>
        <button class="more" data-act="rename-pl" data-id="${esc(pl.id)}">重命名</button>
        <button class="more" data-act="del-pl" data-id="${esc(pl.id)}">删除</button></div>` +
      (list.length ? trackList(list, { currentId: state.currentId }) : placeholder('歌单为空', '在歌曲上点 ⊕ 加入歌单。', '▦'));
  }

  /* ---------------- 设置 ---------------- */
  function settings() {
    const s = Store.settings();
    return `<div class="sec-head"><h2>设置</h2></div>
      <div class="setting-group"><h4>在线曲库</h4>
        <div class="setting-row"><div><div>Jamendo client_id</div><div class="desc">免费申请：devportal.jamendo.com · 个人非商用免费</div></div>
          <div><input type="text" id="jamendoKey" value="${esc(s.jamendoKey || '')}" placeholder="粘贴 client_id"> <button class="btn" data-act="save-key">保存</button></div></div>
      </div>
      <div class="setting-group"><h4>主题外观</h4>
        <div class="setting-row"><div><div>深色主题</div><div class="desc">切换深色 / 浅色</div></div>
          <div class="toggle ${s.theme === 'dark' ? 'on' : ''}" data-act="toggle-theme"></div></div>
      </div>
      <div class="setting-group"><h4>播放</h4>
        <div class="setting-row"><div><div>音量增强</div><div class="desc">当前 +${Math.round((s.volumeBoost || 0) * 100)}%（0-100%）</div></div>
          <input type="range" id="boostRange" min="0" max="1" step="0.05" value="${s.volumeBoost || 0}" style="width:180px"></div>
        <div class="setting-row"><div><div>桌面悬浮歌词</div><div class="desc">独立置顶歌词窗口</div></div>
          <div class="toggle ${s.lyricFloat ? 'on' : ''}" data-act="toggle-float"></div></div>
        <div class="setting-row"><div><div>显示歌词翻译</div></div>
          <div class="toggle ${s.showTranslation ? 'on' : ''}" data-act="toggle-trans"></div></div>
      </div>
      <div class="setting-group"><h4>本地扫描目录</h4>
        <div class="setting-row"><div><div>自动扫描目录</div><div class="desc">${(s.autoScanDirs || []).length ? esc(s.autoScanDirs.join(' · ')) : '未设置'}</div></div>
          <button class="btn ghost" data-act="pick-dirs">选择目录</button></div>
      </div>
      <div class="setting-group"><h4>数据</h4>
        <div class="setting-row"><div><div>曲库统计</div><div class="desc">${Store.tracks().length} 首歌曲 · ${Store.playlists().length} 个歌单</div></div>
          <button class="btn ghost" data-act="export-lib">导出曲库</button></div>
      </div>`;
  }

  g.Views = { home, library, rank, online, favorites, recentView, playlistView, settings, trackList, placeholder, albumCard };
})(window);
