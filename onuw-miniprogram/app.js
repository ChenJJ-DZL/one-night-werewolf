const Data = require('./lib/data.js');
const Engine = require('./lib/engine.js');

/* 音频资源根：与线上站点同源。发布前换成云开发/自有备案域名即可 */
const MEDIA_BASE = 'https://one-night-werewolf-19540.app.workbuddy.host/';
/* 线上站点用 sharecode 门禁：无此参数直连会 403。与网页分享链接同一个码。
   真正的码放在不进仓库的 config.private.js（参考 config.private.example.js），公开仓库里不写死 */
let MEDIA_QS = '';
try { MEDIA_QS = require('./config.private.js').MEDIA_QS || ''; } catch (e) { MEDIA_QS = ''; }

App({
  globalData: {
    appName: '壹夜狼 · 月蚀议会',
    Data: Data,
    Engine: Engine,
    MEDIA_BASE: MEDIA_BASE,
    MEDIA_QS: MEDIA_QS,
    /* 本局状态：配板 → 播报 */
    mode: 'narration',      // narration | full
    players: 6,
    counts: {},
    presetId: 'p6',
    lang: 'zh',
    settings: {
      voice: true, rate: 1, waitSec: 7, paceSec: 5, loneWolf: true,
      voicePack: '05-yunyang',
      volVoice: 1, volSfx: 1, volAmb: 0.5, amb: 0.5
    },
    steps: [],              // 播报幕
    game: null,             // 完整版牌局
    result: null
  },

  onLaunch() {
    this.loadPrefs();
  },

  /* 配板偏好本地存储（小程序无 localStorage） */
  loadPrefs() {
    let p = null;
    try { p = wx.getStorageSync('onuw.prefs.v1'); } catch (e) { p = null; }
    if (!p || typeof p !== 'object') return false;
    const g = this.globalData;
    if (p.players >= 3 && p.players <= 10) g.players = p.players;
    if (p.mode === 'narration' || p.mode === 'full') g.mode = p.mode;
    if (p.lang === 'zh' || p.lang === 'en') g.lang = p.lang;
    if (p.presetId) g.presetId = p.presetId;
    if (p.counts && typeof p.counts === 'object') {
      const ok = {};
      const map = Data.ROLE_MAP;
      Object.keys(p.counts).forEach((k) => { if (map[k]) ok[k] = p.counts[k]; });
      if (Object.keys(ok).length) g.counts = ok;
    }
    /* 音色不继承旧值：默认永远以 DEFAULT_VOICE 为准 */
    if (p.settings) {
      const s = g.settings;
      ['voice', 'rate', 'waitSec', 'paceSec', 'loneWolf', 'volVoice', 'volSfx', 'volAmb', 'amb'].forEach((k) => {
        if (p.settings[k] !== undefined) s[k] = p.settings[k];
      });
    }
    return true;
  },

  savePrefs() {
    const g = this.globalData;
    try {
      wx.setStorageSync('onuw.prefs.v1', {
        schema: 2,
        players: g.players,
        mode: g.mode,
        lang: g.lang,
        presetId: g.presetId,
        counts: g.counts,
        settings: g.settings
      });
    } catch (e) {}
  },

  /* 默认音色兜底 */
  normalizeVoice() {
    const g = this.globalData;
    const has = Data.VOICE_PACKS.some((v) => v.id === g.settings.voicePack);
    if (!has) g.settings.voicePack = Data.DEFAULT_VOICE || '05-yunyang';
    return g.settings.voicePack;
  }
});
