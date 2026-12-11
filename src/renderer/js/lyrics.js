/* MeloWave — 歌词系统
   LRC 解析：逐行时间戳 +  enh LRC 逐字时间戳 + 翻译行(tlrc/双行)
*/
(function (g) {
  'use strict';
  // 渲染层不直接读文件；歌词文本由 app.js 通过主进程读取后传入 parseLRC
  let lines = [];        // [{time, text, chars:[{t,ch}], trans}]
  let translation = {};  // time(ms) -> 译文
  let curIndex = -1;

  // 解析标准 LRC + 增强逐字 [00:12.00][00:12.50]字
  function parseLRC(text) {
    const result = [];
    const transMap = {};
    const lineRe = /\[(\d{1,3}):(\d{2}(?:\.\d{1,3})?)\](.*)$/g;
    String(text).split(/\r?\n/).forEach(raw => {
      const line = raw.trim();
      if (!line) return;
      // 元数据行 [ar:][ti:][offset:] 跳过
      if (/^\[(ar|ti|al|by|offset|length|re|ve):/i.test(line)) return;

      let m, matches = [];
      lineRe.lastIndex = 0;
      while ((m = lineRe.exec(line)) !== null) matches.push(m);
      if (!matches.length) return;

      matches.forEach(match => {
        const min = parseInt(match[1], 10);
        const sec = parseFloat(match[2]);
        const time = min * 60 + sec;
        let content = match[3] || '';

        // 增强歌词逐字时间： [00:12.34]字[00:12.80]词
        const charRe = /\[(\d{1,3}):(\d{2}(?:\.\d{1,3})?)\]/g;
        const chars = [];
        let cm, lastEnd = 0, hasCharTime = false;
        while ((cm = charRe.exec(content)) !== null) {
          hasCharTime = true;
          if (cm.index > lastEnd) chars.push({ text: content.slice(lastEnd, cm.index) });
          const ct = parseInt(cm[1], 10) * 60 + parseFloat(cm[2]);
          chars.push({ text: '', time: ct, startChar: cm.index + cm[0].length });
          lastEnd = cm.index + cm[0].length;
        }
        if (hasCharTime) {
          // 重建纯文本并给每个字分配时间
          const tail = content.slice(lastEnd);
          const tokens = [];
          let buf = '';
          // 逐字时间点序列
          const timePoints = chars.filter(c => c.time !== undefined).map(c => c.time);
          let ti = 0;
          // 纯文本 = 去掉所有时间标签
          const clean = content.replace(/\[\d{1,3}:\d{2}(?:\.\d{1,3})?\]/g, '');
          for (let i = 0; i < clean.length; i++) {
            tokens.push({ ch: clean[i], t: timePoints[ti++] !== undefined ? timePoints[ti - 1] : time + i * 0.25 });
          }
          result.push({ time, text: clean, chars: tokens, isEnh: true });
        } else {
          // 判断是否翻译行：以 @ 或重复时间戳的第二种标记（这里用 [t:] 约定）
          result.push({ time, text: content, chars: null, isEnh: false });
        }
      });
    });

    result.sort((a, b) => a.time - b.time);
    // 去重同一时间点（取更长的文本）
    const dedup = [];
    result.forEach(l => {
      const ex = dedup.find(x => Math.abs(x.time - l.time) < 0.01);
      if (ex) { if (l.text.length > ex.text.length) Object.assign(ex, l); }
      else dedup.push(l);
    });
    lines = dedup;
    return lines;
  }

  // 解析翻译文件（同为 LRC，按时间对齐）
  function parseTranslation(text) {
    const re = /\[(\d{1,3}):(\d{2}(?:\.\d{1,3})?)\](.*)$/;
    const map = {};
    String(text).split(/\r?\n/).forEach(raw => {
      const m = raw.trim().match(re);
      if (!m) return;
      const key = Math.round((parseInt(m[1], 10) * 60 + parseFloat(m[2])) * 1000);
      map[key] = m[3].trim();
    });
    translation = map;
    return map;
  }

  // 根据当前时间返回 {index, line, activeChar, trans}
  function locate(sec) {
    if (!lines.length) return null;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= sec + 0.05) idx = i; else break;
    }
    if (idx < 0) return { index: -1, line: null, activeChar: -1, trans: '' };
    const line = lines[idx];
    let activeChar = -1;
    if (line.chars && line.chars.length) {
      for (let i = 0; i < line.chars.length; i++) {
        if (line.chars[i].t <= sec + 0.05) activeChar = i; else break;
      }
    }
    const trans = translation[Math.round(line.time * 1000)] || '';
    return { index: idx, line, activeChar, trans };
  }

  // 生成右侧面板歌词 HTML
  function renderHTML(showTrans) {
    if (!lines.length) return '<div class="empty" style="padding:30px 8px"><p>' +
      '暂无歌词。<br>把同名 .lrc 文件放到音乐文件旁边，或用「加载歌词」按钮导入。</p>' +
      '<div class="cta"><button class="btn ghost" id="loadLrcBtn">加载歌词文件</button></div></div>';
    return lines.map((l, i) => {
      let textHTML;
      if (l.isEnh && l.chars) {
        textHTML = l.chars.map(c => `<span class="lchar" data-ci="${i}">${esc(c.ch)}</span>`).join('');
      } else textHTML = esc(l.text);
      const tr = (showTrans && translation[Math.round(l.time * 1000)])
        ? `<span class="trans">${esc(translation[Math.round(l.time * 1000)])}</span>` : '';
      return `<div class="lyric-line" data-li="${i}">${textHTML}${tr}</div>`;
    }).join('');
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function clear() { lines = []; translation = {}; curIndex = -1; }

  g.Lyrics = { parseLRC, parseTranslation, locate, renderHTML, clear, get lines() { return lines; } };
})(window);
