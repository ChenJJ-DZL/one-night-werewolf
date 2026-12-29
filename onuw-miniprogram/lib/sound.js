/* 环境音 + 角色音效（小程序版）
   小程序没有 Web Audio：用两条独立的 InnerAudioContext 各自音量，
   做不到网页的 GainNode 精确分层与闪避，但"人声优先、背景独立"能保住 */
function G() { return getApp().globalData; }

const SCENES = [
  { id: 'office', zh: '会议室', en: 'Meeting room' },
  { id: 'cafe', zh: '咖啡馆', en: 'Café' },
  { id: 'campfire', zh: '篝火', en: 'Campfire' },
  { id: 'rain', zh: '雨夜', en: 'Rain' },
  { id: 'library', zh: '图书馆', en: 'Library' },
  { id: 'restaurant', zh: '餐厅', en: 'Restaurant' },
  { id: 'street', zh: '街道', en: 'Street' },
  { id: 'station', zh: '车站', en: 'Station' },
  { id: 'airport', zh: '机场', en: 'Airport' },
  { id: 'supermarket', zh: '超市', en: 'Supermarket' }
];

const Sound = {
  bed: null,
  bedOn: false,

  base() { return G().MEDIA_BASE || ''; },
  qs() { return G().MEDIA_QS || ''; },

  sceneLabel(id, lang) {
    const s = SCENES.filter((x) => x.id === id)[0] || SCENES[0];
    return lang === 'en' ? s.en : s.zh;
  },

  ambVolume() {
    const s = G().settings;
    return Math.max(0, Math.min(1, (s.volAmb || 0) * (s.amb || 0)));
  },

  sfxVolume() {
    const s = G().settings;
    return Math.max(0, Math.min(1, s.volSfx || 0));
  },

  /* 播报开始：环境音循环铺底 */
  startBed(sceneId) {
    const base = this.base();
    if (!base) return;
    const vol = this.ambVolume();
    if (vol <= 0) return;
    if (!this.bed) {
      const a = wx.createInnerAudioContext();
      a.loop = true;
      a.obeyMuteSwitch = false;
      a.onError(() => {});
      this.bed = a;
    }
    this.bed.volume = vol;
    this.bed.src = base + 'ambience/amb-' + (sceneId || 'office') + '.mp3' + this.qs();
    try { this.bed.play(); this.bedOn = true; } catch (e) {}
  },

  stopBed() {
    this.bedOn = false;
    if (this.bed) { try { this.bed.stop(); } catch (e) {} }
  },

  /* 角色登场音效 */
  sfxFor(roleId) {
    const base = this.base();
    if (!base) return;
    const vol = this.sfxVolume();
    if (vol <= 0) return;
    const a = wx.createInnerAudioContext();
    a.obeyMuteSwitch = false;
    a.volume = vol;
    a.onError(() => {});
    a.onEnded(() => { try { a.destroy(); } catch (e) {} });
    const v = (G().Data && G().Data.APP_VER) || '';
    a.src = base + 'rolesfx/sfx-' + roleId + '.mp3' + this.qs() + (v ? '&ver=' + encodeURIComponent(v) : '');
    try { a.play(); } catch (e) {}
  },

  sting(name) {
    const base = this.base();
    if (!base) return;
    const vol = this.sfxVolume();
    if (vol <= 0) return;
    const a = wx.createInnerAudioContext();
    a.obeyMuteSwitch = false;
    a.volume = vol;
    a.onError(() => {});
    a.onEnded(() => { try { a.destroy(); } catch (e) {} });
    const v = (G().Data && G().Data.APP_VER) || '';
    a.src = base + 'rolesfx/sfx-' + name + '.mp3' + this.qs() + (v ? '&ver=' + encodeURIComponent(v) : '');
    try { a.play(); } catch (e) {}
  }
};

Sound.SCENES = SCENES;
module.exports = Sound;
