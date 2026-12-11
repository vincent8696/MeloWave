/* MeloWave — 音频引擎
   基于 Web Audio API：10段均衡器 + 预设 + 频谱分析 + 音量增强 + 淡入淡出
*/
(function (g) {
  'use strict';

  const audio = document.getElementById('audio');
  const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const PRESETS = {
    flat:     [0,0,0,0,0,0,0,0,0,0],
    bass:     [7,6,4,2,0,-1,-2,-2,-2,-2],      // 重低音
    vocal:    [-2,-2,-1,1,4,5,4,2,0,-1],      // 人声
    rock:     [5,4,2,-1,-2,1,3,5,5,4],        // 摇滚
    pop:      [2,3,4,2,-1,-2,-1,2,3,2],       // 流行
    classical:[3,2,1,0,0,1,2,3,2,1],
    jazz:     [3,2,1,2,-1,-1,0,2,3,3],
    electronic:[6,5,3,1,-1,2,4,5,4,3]
  };

  let ctx = null, source = null, filters = [], analyser = null, gainNode = null;
  let initialized = false;
  let eqEnabled = false;
  let boost = 1.0;
  let spectrumData = null;

  function init() {
    if (initialized) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      source = ctx.createMediaElementSource(audio);
      gainNode = ctx.createGain();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;
      spectrumData = new Uint8Array(analyser.frequencyBinCount);

      // 10 段 peaking 滤波器串联
      filters = BANDS.map((hz, i) => {
        const f = ctx.createBiquadFilter();
        f.type = i === 0 ? 'lowshelf' : (i === BANDS.length - 1 ? 'highshelf' : 'peaking');
        f.frequency.value = hz;
        if (f.type === 'peaking') f.Q.value = 1.0;
        f.gain.value = 0;
        return f;
      });

      // 连接链：source -> filters -> gain -> analyser -> destination
      let node = source;
      filters.forEach(f => { node.connect(f); node = f; });
      node.connect(gainNode);
      gainNode.connect(analyser);
      analyser.connect(ctx.destination);

      initialized = true;
      applySettings();
    } catch (e) { console.warn('AudioContext init failed', e); }
  }

  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); }

  function applySettings() {
    if (!ctx) return;
    const s = (window.Store && Store.settings()) || {};
    eqEnabled = !!s.eqEnabled;
    boost = 1.0 + (s.volumeBoost || 0); // 0..1 -> 1..2
    const bands = s.eqBands || PRESETS.flat;
    filters.forEach((f, i) => {
      // 关闭 EQ 时把所有段归零
      f.gain.setTargetAtTime(eqEnabled ? (bands[i] || 0) : 0, ctx.currentTime, 0.02);
    });
    gainNode.gain.setTargetAtTime(boost, ctx.currentTime, 0.02);
  }

  function setBand(i, db) {
    if (!ctx || !filters[i]) return;
    filters[i].gain.setTargetAtTime(db, ctx.currentTime, 0.015);
  }
  function setPreset(name) {
    const p = PRESETS[name] || PRESETS.flat;
    if (!ctx) return;
    p.forEach((v, i) => filters[i].gain.setTargetAtTime(v, ctx.currentTime, 0.02));
  }
  function setEQEnabled(on) {
    eqEnabled = on;
    if (ctx) {
      const bands = on ? ((window.Store && Store.settings().eqBands) || PRESETS.flat) : PRESETS.flat;
      bands.forEach((v, i) => filters[i].gain.setTargetAtTime(v, ctx.currentTime, 0.02));
    }
  }
  function setBoost(v) {
    boost = 1 + v;
    if (ctx) gainNode.gain.setTargetAtTime(boost, ctx.currentTime, 0.02);
  }

  // 频谱数据：返回 0..1 的数组（用于可视化）
  function spectrum() {
    if (!analyser || !spectrumData) return null;
    analyser.getByteFrequencyData(spectrumData);
    const out = [];
    const n = 32;
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(i / n * spectrumData.length * 0.7);
      out.push(spectrumData[idx] / 255);
    }
    return out;
  }

  // 淡入淡出：切歌时平滑
  function fadeOut(ms, done) {
    if (!ctx || !gainNode) { done && done(); return; }
    const now = ctx.currentTime;
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(gainNode.gain.value, now);
    gainNode.gain.linearRampToValueAtTime(0, now + ms / 1000);
    setTimeout(() => { done && done(); }, ms);
  }
  function fadeIn(ms) {
    if (!ctx || !gainNode) return;
    const now = ctx.currentTime;
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(boost, now + ms / 1000);
  }

  g.AudioEngine = {
    init, resume, applySettings, setBand, setPreset, setEQEnabled, setBoost,
    spectrum, fadeOut, fadeIn, BANDS, PRESETS,
    get enabled() { return eqEnabled; }
  };
})(window);
