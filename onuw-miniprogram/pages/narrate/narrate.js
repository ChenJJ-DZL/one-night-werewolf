/* 懒取 App：模块顶层 getApp() 可能拿到 undefined */
function G() { return getApp().globalData; }
const D = require('../../lib/data.js');
const Voice = require('../../lib/voice.js');
const Sound = require('../../lib/sound.js');

Page({
  data: {
    idx: 0,
    total: 0,
    done: 0,
    kicker: '',
    title: '',
    text: '',
    art: '',
    isRole: false,
    paused: false,
    audioReady: false,
    dots: []
  },

  onLoad() {
    const g = G();
    this.steps = g.steps || [];
    this.idx = 0;
    this.paused = false;
    this.timer = null;
    if (!this.steps.length) {
      wx.showToast({ title: '没有可播报的幕', icon: 'none' });
      return;
    }
    this.setData({ total: this.steps.length });
    Sound.startBed(g.settings.ambScene || 'office');
    /* 清单是异步的，先渲染字幕，音频就绪后再开播 */
    Voice.load(g.settings.voicePack).then((ok) => {
      this.setData({ audioReady: !!ok });
      this.render();
    });
  },

  onUnload() {
    clearTimeout(this.timer);
    Voice.stop();
    Sound.stopBed();
  },

  onHide() {
    clearTimeout(this.timer);
    Voice.pause();
  },

  onShow() {
    if (this.paused) return;
    Voice.resume();
    if (this.shouldAuto) this.scheduleNext();
  },

  /* 当前幕的展示数据 */
  stepView(step) {
    const lang = G().lang;
    let kicker = 'NIGHT';
    let title = '';
    let text = '';
    let art = '';
    let isRole = false;

    if (step.type === 'role' && step.roleId) {
      const r = D.ROLE_MAP[step.roleId];
      isRole = true;
      art = '/assets/art/' + r.id + '.webp';
      title = r.name[lang];
      kicker = D.FACTIONS[r.faction][lang];
      text = (step.open && step.open[lang]) || '';
    } else if (step.type === 'dawn') {
      title = '天亮了';
      kicker = 'DAWN';
      text = (step.open && step.open[lang]) || '';
    } else {
      title = '天黑请闭眼';
      kicker = 'NIGHT FALLS';
      text = (step.open && step.open[lang]) || '';
    }
    return { kicker: kicker, title: title, text: text, art: art, isRole: isRole };
  },

  render() {
    const step = this.steps[this.idx];
    if (!step) return;
    const v = this.stepView(step);
    const dots = this.steps.map((s, i) => (i < this.idx ? 'done' : (i === this.idx ? 'now' : '')));
    this.setData({
      idx: this.idx,
      done: this.idx,
      kicker: v.kicker,
      title: v.title,
      text: v.text,
      art: v.art,
      isRole: v.isRole,
      dots: dots,
      paused: this.paused
    });
    if (!this.paused) {
      if (step.type === 'role' && step.roleId) Sound.sfxFor(step.roleId);
      else if (step.type === 'dawn') Sound.sting('dawn');
      this.playCurrent();
    }
  },

  playCurrent() {
    const step = this.steps[this.idx];
    if (!step) return;
    const lang = G().lang;
    const text = (step.open && step.open[lang]) || '';
    this.shouldAuto = true;
    Voice.say(text, () => {
      if (this.paused) return;
      /* 角色台词：成片优先（quotes/<lang>/<roleId>.mp3），捣蛋鬼跳过 -> 直接进入停顿 */
      if (step.type === 'role' && step.roleId) {
        Voice.sayQuote(step.roleId, lang, () => {
          if (this.paused) return;
          this.scheduleNext();
        });
      } else if (step.type === 'dawn' && ((G().counts || {}).villager || 0) > 0) {
        /* 播报最后几秒：整夜不行动的村民台词（唔——睡得真香） */
        Voice.sayQuote('villager', lang, () => {
          if (this.paused) return;
          this.scheduleNext();
        });
      } else {
        this.scheduleNext();
      }
    });
  },

  scheduleNext() {
    clearTimeout(this.timer);
    const wait = Math.max(1500, (G().settings.paceSec || 5) * 1000);
    this.timer = setTimeout(() => this.next(true), wait);
  },

  next(auto) {
    if (this.idx >= this.steps.length - 1) {
      if (auto) this.finish();
      return;
    }
    this.idx += 1;
    this.render();
  },

  finish() {
    clearTimeout(this.timer);
    Voice.stop();
    wx.showModal({
      title: '播报结束',
      content: '天亮了，请所有人睁眼。把牌翻开放到面前，开始两轮发言。',
      confirmText: '回到配板',
      showCancel: false,
      success: () => {
        G().steps = [];
        wx.navigateBack({ delta: 1 });
      }
    });
  },

  onPrev() {
    clearTimeout(this.timer);
    Voice.stop();
    this.idx = Math.max(0, this.idx - 1);
    this.paused = false;
    this.render();
  },

  onNext() {
    clearTimeout(this.timer);
    Voice.stop();
    if (this.idx >= this.steps.length - 1) { this.finish(); return; }
    this.idx += 1;
    this.paused = false;
    this.render();
  },

  onPause() {
    this.paused = !this.paused;
    if (this.paused) {
      clearTimeout(this.timer);
      Voice.pause();
      this.setData({ paused: true });
    } else {
      this.setData({ paused: false });
      Voice.resume();
      this.scheduleNext();
    }
  },

  onExit() {
    wx.showModal({
      title: '放弃本次播报',
      content: '回到配板页，本局进度不保留。',
      confirmText: '放弃',
      cancelText: '继续',
      success: (res) => {
        if (!res.confirm) return;
        clearTimeout(this.timer);
        Voice.stop();
        G().steps = [];
        wx.navigateBack({ delta: 1 });
      }
    });
  }
});
