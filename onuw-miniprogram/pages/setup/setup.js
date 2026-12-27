/* 懒取 App：模块顶层 getApp() 可能拿到 undefined */
function G() { return getApp().globalData; }
const D = require('../../lib/data.js');
const E = require('../../lib/engine.js');
const Sound = require('../../lib/sound.js');
const Voice = require('../../lib/voice.js');
const PREVIEW_TEXT = '预言家请睁眼。查看一名玩家的身份，或者查看两张中心牌。';

const GROUP_ORDER = [
  { key: 'good', label: '好人阵营' },
  { key: 'wolf', label: '狼人阵营' },
  { key: 'bad', label: '爪牙' },
  { key: 'none', label: '无阵营' }
];

function sumCounts(counts) {
  return Object.keys(counts).reduce((a, k) => a + (counts[k] || 0), 0);
}

Page({
  data: {
    lang: 'zh',
    mode: 'narration',
    players: 6,
    presetId: 'p6',
    groups: [],
    total: 0,
    need: 9,
    deckOk: false,
    deckText: '',
    canDeal: false,
    presets: [],
    voices: [],
    scenes: [],
    sceneId: 'office',
    voiceState: '',
    settings: {},
    showAdv: false,
    rateText: '1.00×',
    paceText: '5s',
    volumes: { voice: 100, sfx: 100, amb: 50, env: 50 }
  },

  onLoad() {
    const g = G();
    if (!Object.keys(g.counts).length) this.applyPreset('p6', true);
    g.settings.voicePack = getApp().normalizeVoice();
    this.render();
  },

  onShow() {
    this.render();
  },

  tr(key, args) {
    const T = D.T[G().lang] || D.T.zh;
    let s = T[key] || key;
    if (args && args.length) args.forEach((v, i) => { s = s.replace('{' + i + '}', v); });
    return s;
  },

  applyPreset(id, silent) {
    const g = G();
    const p = D.PRESETS.filter((x) => x.id === id)[0];
    if (!p) return;
    g.counts = Object.assign({}, p.counts);
    g.players = p.players;
    g.presetId = id;
    if (!silent) getApp().savePrefs();
  },

  /* 任何手动改动 → 预设转为自定义 */
  markCustom() {
    const g = G();
    g.presetId = 'custom';
    getApp().savePrefs();
  },

  render() {
    const g = G();
    const lang = g.lang;
    const counts = g.counts;
    const need = g.players + 3;
    const total = sumCounts(counts);

    const groups = GROUP_ORDER.map((grp) => {
      const rows = D.ROLES.filter((r) => r.faction === grp.key).map((r) => ({
        id: r.id,
        zh: r.name.zh,
        en: r.name.en,
        max: r.max,
        qty: counts[r.id] || 0,
        hint: (r.hint && r.hint[lang]) || '',
        faction: grp.key
      }));
      const subtotal = rows.reduce((a, r) => a + r.qty, 0);
      return { key: grp.key, label: D.FACTIONS[grp.key][lang], rows: rows, subtotal: subtotal };
    }).filter((x) => x.rows.length);

    const presets = D.PRESETS.map((p) => ({
      id: p.id,
      label: this.tr(p.key),
      active: g.presetId === p.id
    }));

    const voices = D.VOICE_PACKS.map((v) => ({
      id: v.id,
      name: v.name[lang],
      note: v.note[lang],
      active: g.settings.voicePack === v.id,
      def: v.id === (D.DEFAULT_VOICE || '05-yunyang')
    }));

    this.setData({
      lang: lang,
      mode: g.mode,
      players: g.players,
      presetId: g.presetId,
      groups: groups,
      total: total,
      need: need,
      deckOk: total === need,
      deckText: total === need ? ('共 ' + total + ' 张 · 可以开局') : (total < need ? ('还差 ' + (need - total) + ' 张') : ('多了 ' + (total - need) + ' 张')),
      canDeal: total === need,
      presets: presets,
      voices: voices,
      scenes: Sound.SCENES.map((sc) => ({ id: sc.id, label: sc.zh, active: (g.settings.ambScene || 'office') === sc.id })),
      sceneId: g.settings.ambScene || 'office',
      settings: g.settings,
      rateText: Number(g.settings.rate).toFixed(2) + '×',
      paceText: g.settings.paceSec + 's',
      volumes: {
        voice: Math.round(g.settings.volVoice * 100),
        sfx: Math.round(g.settings.volSfx * 100),
        amb: Math.round(g.settings.volAmb * 100),
        env: Math.round(g.settings.amb * 100)
      }
    });
  },

  /* ---------- 交互 ---------- */
  onMode(e) {
    const g = G();
    g.mode = e.currentTarget.dataset.mode;
    getApp().savePrefs();
    this.render();
  },

  onPlayers(e) {
    const g = G();
    g.players = Number(e.currentTarget.dataset.n);
    getApp().savePrefs();
    this.render();
  },

  onPreset(e) {
    this.applyPreset(e.currentTarget.dataset.id);
    this.render();
  },

  onQty(e) {
    const g = G();
    const id = e.currentTarget.dataset.id;
    const delta = Number(e.currentTarget.dataset.delta);
    const role = D.ROLE_MAP[id];
    if (!role) return;
    const cur = g.counts[id] || 0;
    const next = Math.max(0, Math.min(role.max, cur + delta));
    if (next === cur) return;
    if (next === 0) delete g.counts[id]; else g.counts[id] = next;
    this.markCustom();
    this.render();
  },

  onToggleAdv() {
    this.setData({ showAdv: !this.data.showAdv });
  },

  onVoice(e) {
    const g = G();
    g.settings.voicePack = e.currentTarget.dataset.id;
    getApp().savePrefs();
    this.render();
    this.previewPackage(g.settings.voicePack);
  },

  previewPackage(packId) {
    const g = G();
    const v = D.VOICE_PACKS.filter((x) => x.id === packId)[0];
    this.setData({ voiceState: '正在试听 · ' + (v ? v.name[g.lang] : packId) });
    Voice.load(packId).then((ok) => {
      if (!ok) { this.setData({ voiceState: '语音包未就绪（域名未校验即可试听）' }); return; }
      Voice.say(PREVIEW_TEXT);
    });
  },

  onScene(e) {
    const g = G();
    g.settings.ambScene = e.currentTarget.dataset.id;
    getApp().savePrefs();
    this.render();
    Sound.startBed(g.settings.ambScene);
  },

  onVoiceReset() {
    const g = G();
    g.settings.voicePack = D.DEFAULT_VOICE || '05-yunyang';
    getApp().savePrefs();
    this.render();
    this.previewPackage(g.settings.voicePack);
  },

  onUnload() { Voice.stop(); },

  onRate(e) { const g = G(); g.settings.rate = e.detail.value / 100; getApp().savePrefs(); this.render(); },
  onPace(e) { const g = G(); g.settings.paceSec = e.detail.value; getApp().savePrefs(); this.render(); },
  onVolVoice(e) { const g = G(); g.settings.volVoice = e.detail.value / 100; getApp().savePrefs(); this.render(); },
  onVolSfx(e) { const g = G(); g.settings.volSfx = e.detail.value / 100; getApp().savePrefs(); this.render(); },
  onVolAmb(e) { const g = G(); g.settings.volAmb = e.detail.value / 100; getApp().savePrefs(); this.render(); },
  onEnv(e) { const g = G(); g.settings.amb = e.detail.value / 100; getApp().savePrefs(); this.render(); },

  onLone(e) { const g = G(); g.settings.loneWolf = e.detail.value; getApp().savePrefs(); this.render(); },

  onDeal() {
    const g = G();
    if (!this.data.canDeal) {
      wx.showToast({ title: this.data.deckText, icon: 'none' });
      return;
    }
    if (g.mode === 'narration') {
      const steps = E.buildNarrationSteps(g.counts, { loneWolf: g.settings.loneWolf });
      if (!steps || !steps.length) {
        wx.showToast({ title: '这台板子没有夜间播报', icon: 'none' });
        return;
      }
      g.steps = steps;
      g.game = null;
      getApp().savePrefs();
      wx.navigateTo({ url: '/pages/narrate/narrate' });
      return;
    }
    /* 完整版：牌局先建好，夜间行动面板在下一版接入 */
    g.game = E.createGame({ counts: g.counts, players: g.players, loneWolf: g.settings.loneWolf });
    g.steps = E.buildNarrationSteps(g.counts, { loneWolf: g.settings.loneWolf });
    getApp().savePrefs();
    wx.showModal({
      title: '完整版',
      content: '牌局已生成（' + g.game.deck.length + ' 张，中央 3 张）。夜间行动面板与投票结算正在接入，当前可先用播报版走完流程。',
      showCancel: false
    });
  }
});
