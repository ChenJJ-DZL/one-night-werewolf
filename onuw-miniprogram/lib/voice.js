/* 播报语音（小程序版）
   与网页同一套音色包：voice/<packId>.json（文本 → 文件名）+ voice/<packId>/<hash>.mp3
   注意：InnerAudioContext 的 onEnded 只注册一次，用 token 区分当前句；
   否则连续 say 时旧回调里的 stop() 会把新音频掐断 */
/* getApp() 必须延迟调用：页面模块顶层求值时 App 可能尚未注册 */
function G() { return getApp().globalData; }

const Voice = {
  packId: '',
  lines: null,
  audio: null,
  speaking: false,
  token: 0,
  _pending: null,

  base() { return G().MEDIA_BASE || ''; },
  qs() { return G().MEDIA_QS || ''; },

  /* 拉清单（约 2KB），失败返回 false —— 调用方回落到字幕模式 */
  load(packId) {
    if (this.lines && this.packId === packId) return Promise.resolve(true);
    const base = this.base();
    if (!base) return Promise.resolve(false);
    return new Promise((resolve) => {
      wx.request({
        url: base + 'voice/' + packId + '.json' + this.qs(),
        method: 'GET',
        timeout: 8000,
        success: (res) => {
          if (res.statusCode === 200 && res.data && res.data.lines) {
            this.lines = res.data.lines;
            this.packId = packId;
            resolve(true);
          } else resolve(false);
        },
        fail: () => resolve(false)
      });
    });
  },

  urlFor(text) {
    if (!this.lines) return '';
    const keys = Object.keys(this.lines);
    for (let i = 0; i < keys.length; i++) {
      if (this.lines[keys[i]] === text) return this.base() + 'voice/' + this.packId + '/' + keys[i] + '.mp3' + this.qs();
    }
    return '';
  },

  ensureAudio() {
    if (this.audio) return this.audio;
    const a = wx.createInnerAudioContext();
    a.obeyMuteSwitch = false;
    a.onEnded(() => { const p = this._pending; if (p) this._finish(p.token); });
    a.onError(() => { const p = this._pending; if (p) this._fail(p.token); });
    this.audio = a;
    return a;
  },

  volume() {
    const s = G().settings;
    return Math.max(0, Math.min(1, s.volVoice === undefined ? 1 : s.volVoice));
  },

  /* 播一句；onDone 必定回调（音频失败按估算时长兜底），返回 Promise */
  say(text, onDone) {
    const token = ++this.token;
    const a = this.ensureAudio();
    const url = this.urlFor(text);
    if (this._pending && this._pending.guard) clearTimeout(this._pending.guard);
    this._pending = { token: token, onDone: onDone, finished: false, guard: null, text: text };

    if (!url) {
      this.speaking = false;
      this._pending.finished = true;
      if (onDone) onDone();
      return Promise.resolve(false);
    }

    this.speaking = true;
    a.volume = this.volume();
    a.src = url;
    const p = this._pending;
    p.guard = setTimeout(() => { this._finish(token); }, 30000);
    try { a.play(); } catch (e) { this._finish(token); }
    return Promise.resolve(true);
  },

  /* 角色台词成片：quotes/<lang>/<roleId>.mp3（拟声词音效 + 角色自己的配音，独立于旁白音色包）
     捣蛋鬼本轮跳过、其余 21 条沿用同一套 InnerAudioContext；onDone 必定回调 */
  sayQuote(roleId, lang, onDone) {
    const SKIP = { troublemaker: 1 };
    const base = this.base();
    if (!roleId || SKIP[roleId] || !base) {
      if (onDone) onDone();
      return Promise.resolve(false);
    }
    const token = ++this.token;
    const a = this.ensureAudio();
    const ver = (G().Data && G().Data.APP_VER) || '';
    const url = base + 'quotes/' + (lang === 'en' ? 'en' : 'zh') + '/' + roleId + '.mp3' + this.qs() + (ver ? '&ver=' + encodeURIComponent(ver) : '');
    if (this._pending && this._pending.guard) clearTimeout(this._pending.guard);
    this._pending = { token: token, onDone: onDone, finished: false, guard: null, text: 'quote:' + roleId };
    this.speaking = true;
    a.volume = this.volume();
    a.src = url;
    const p = this._pending;
    p.guard = setTimeout(() => { this._finish(token); }, 30000);
    try { a.play(); } catch (e) { this._finish(token); }
    return Promise.resolve(true);
  },

  _finish(token) {
    const p = this._pending;
    if (!p || p.token !== token || p.finished) return;
    p.finished = true;
    clearTimeout(p.guard);
    this.speaking = false;
    if (token === this.token && p.onDone) p.onDone();
  },

  /* 播放失败（域名未白名单、网络断）：按字数估算，让流程走下去 */
  _fail(token) {
    const p = this._pending;
    if (!p || p.token !== token || p.finished) return;
    const est = Math.min(12000, Math.max(2500, (p.text || '').length * 240));
    clearTimeout(p.guard);
    p.guard = setTimeout(() => { this._finish(token); }, est);
  },

  stop() {
    this.token++;
    this.speaking = false;
    if (this._pending) {
      this._pending.finished = true;
      if (this._pending.guard) clearTimeout(this._pending.guard);
    }
    if (this.audio) { try { this.audio.stop(); } catch (e) {} }
  },

  pause() { if (this.audio) { try { this.audio.pause(); } catch (e) {} } },
  resume() { if (this.audio) { try { this.audio.play(); } catch (e) {} } }
};

module.exports = Voice;
