/* MeloWave — Jamendo CC 在线曲库（渲染层）
   合规：只连 Jamendo CC 授权曲库，展示作者与授权链接。client_id 由用户免费申请。*/
(function (g) {
  'use strict';
  const BASE = 'https://api.jamendo.com/v3.0';
  const TAGS = ['chill','pop','rock','jazz','electronic','ambient','acoustic','hiphop','classical','cinematic','folk','indie'];

  const key = () => ((window.Store && Store.settings().jamendoKey) || '').trim();

  async function req(endpoint, params) {
    if (!key()) throw { message: '请先在设置里填写 Jamendo client_id' };
    const q = Object.assign({ client_id: key(), format: 'json', limit: 24 }, params || {});
    const usp = new URLSearchParams();
    Object.keys(q).forEach(k => { if (q[k] !== '' && q[k] != null) usp.set(k, q[k]); });
    let resp;
    try { resp = await fetch(`${BASE}/${endpoint}/?${usp}`); }
    catch (e) { throw { message: '网络错误，无法连接曲库' }; }
    const data = await resp.json();
    if ((data.headers || {}).status !== 'success') {
      const h = data.headers || {};
      throw { message: h.code === 5 ? 'client_id 无效，请核对' : (h.error_message || '曲库请求失败') };
    }
    return data.results || [];
  }

  function map(t) {
    return {
      id: 'jam_' + t.id, source: 'online',
      title: t.name || '未知曲目', artist: t.artist_name || '未知音乐人',
      album: t.album_name || '', duration: t.duration || 0,
      audio: t.audio || '', src: t.audio || '',
      licenseUrl: t.license_ccurl || '', license: t.license || '',
      shareUrl: t.share_url || ''
    };
  }

  async function discover(params) {
    const rows = await req('tracks', Object.assign({ order: 'popularity_total', include: 'musicinfo' }, params || {}));
    return rows.map(map).filter(t => t.audio);
  }
  async function byTag(tag) { return discover({ tags: tag, order: 'popularity_total', limit: 24 }); }
  async function search(q) { return discover({ search: q, order: 'popularity_total' }); }

  g.Jamendo = { TAGS, discover, byTag, search, SIGNUP: 'https://devportal.jamendo.com/' };
})(window);
