/* =========================================================================
   壹夜狼 · 月蚀议会 — 音频系统
   四轨并发：人声（最高优先级）/ 关键音效 / 拟音 / 持续环境白噪音
   全部由 Web Audio 合成，零素材依赖。
   ========================================================================= */
(function (root) {
  'use strict';

  /* 真实录音环境音（来源：Moodist, MIT, 录音为 CC0/CC BY）
     全部单声道 44.1k / 80kbps，响度统一到 -23 LUFS，首尾 50ms 渐变消爆音。 */
  const SCENES = [
    { id: 'office', file: 'ambience/amb-office.mp3', zh: '会议室', en: 'Meeting room' },
    { id: 'cafe', file: 'ambience/amb-cafe.mp3', zh: '咖啡馆', en: 'Cafe' },
    { id: 'library', file: 'ambience/amb-library.mp3', zh: '图书馆', en: 'Library' },
    { id: 'restaurant', file: 'ambience/amb-restaurant.mp3', zh: '餐厅', en: 'Restaurant' },
    { id: 'supermarket', file: 'ambience/amb-supermarket.mp3', zh: '商场', en: 'Mall' },
    { id: 'station', file: 'ambience/amb-station.mp3', zh: '地铁站', en: 'Metro station' },
    { id: 'airport', file: 'ambience/amb-airport.mp3', zh: '机场', en: 'Airport' },
    { id: 'street', file: 'ambience/amb-street.mp3', zh: '马路', en: 'Street' },
    { id: 'campfire', file: 'ambience/amb-campfire.mp3', zh: '篝火', en: 'Campfire' },
    { id: 'rain', file: 'ambience/amb-rain.mp3', zh: '雨窗', en: 'Rain' }
  ];
  /* 电平基准（2026-12-13 实测定标）
     人声：音色包整体 +3.2 dB 重编码 + alimiter(-1 dBFS) → RMS 约 -18.8、峰值 -1.3
     环境音：office/rain/cafe 实测 RMS 约 -23.1；角色音效最响 -18.2（confirm）
     同 100% 时的实测差：
       人声 -18.8 vs 环境 -30.9（0.45 + master 0.9）→ 高 12.1 dB
       人声 -18.8 vs 音效 -24.4（0.55）→ 高 5.6 dB
     均 ≥ 1.5 dB 要求，且白噪音仍保留原掩蔽强度。 */
  const AMB_BASE = 0.45;

  /* 角色专属音效：真实录音裁剪（Moodist CC0 / Mixkit 免费授权），
     每个 0.8–3.2 秒，峰值对齐起音。加载失败时自动回落到合成音。 */
  const SFX_FILES = {
    werewolf: 'sfx-werewolf.mp3', alphawolf: 'sfx-alphawolf.mp3',
    mysticwolf: 'sfx-mysticwolf.mp3', dreamwolf: 'sfx-dreamwolf.mp3',
    minion: 'sfx-minion.mp3', troublemaker: 'sfx-troublemaker.mp3',
    drunk: 'sfx-drunk.mp3', hunter: 'sfx-hunter.mp3',
    witch: 'sfx-witch.mp3', robber: 'sfx-robber.mp3',
    insomniac: 'sfx-insomniac.mp3', cursed: 'sfx-cursed.mp3',
    prince: 'sfx-prince.mp3', pi: 'sfx-pi.mp3',
    tanner: 'sfx-tanner.mp3', seer: 'sfx-seer.mp3',
    apprentice: 'sfx-apprentice.mp3', idiot: 'sfx-idiot.mp3',
    mason: 'sfx-mason.mp3', doppelganger: 'sfx-doppelganger.mp3',
    sentinel: 'sfx-sentinel.mp3', villager: 'sfx-villager.mp3',
    dawn: 'sfx-dawn.mp3', confirm: 'sfx-confirm.mp3', vote: 'sfx-vote.mp3'
  };

  const Audio = {
    ctx: null,
    master: null, comp: null, analyser: null,
    busVoiceRef: null,
    ambGain: null, foleyGain: null, sfxGain: null,
    bufs: { white: null, pink: null, brown: null },
    bed: [],
    media: null, mediaSrc: null, sceneGain: null, scene: 'office',
    sfxBuf: {}, sfxLoading: false,
    bedPaused: false, bedMuted: false,
    sceneTimer: null, sceneFadeTimer: null, previewTimer: null, scenePreview: false,
    running: false,
    muted: false,
    levels: { amb: 0.8, foley: 0.7, sfx: 1, voice: 1 },
    foleyTimer: null,
    lastFoley: '',
    ducked: false,
    _duckTimer: null,

    ensure: function () {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return false;
      if (!this.ctx) {
        const ctx = new AC();
        this.ctx = ctx;

        this.comp = ctx.createDynamicsCompressor();
        this.comp.threshold.value = -16;
        this.comp.knee.value = 22;
        this.comp.ratio.value = 3.6;
        this.comp.attack.value = 0.004;
        this.comp.release.value = 0.2;

        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;

        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.smoothingTimeConstant = 0.75;

        // 三条被闪避的总线（人声不经过它们，故永远压不住人声）
        this.ambGain = ctx.createGain();
        this.foleyGain = ctx.createGain();
        this.sfxGain = ctx.createGain();
        this.sceneGain = ctx.createGain();
        this.sceneGain.gain.value = 0.0001;
        this.sceneGain.connect(this.ambGain);
        this.ambGain.gain.value = AMB_BASE * this.levels.amb;
        this.foleyGain.gain.value = 0.36 * this.levels.foley;
        this.sfxGain.gain.value = 0.55 * this.levels.sfx;

        this.ambGain.connect(this.comp);
        this.foleyGain.connect(this.comp);
        this.sfxGain.connect(this.comp);
        this.comp.connect(this.master);
        this.master.connect(this.analyser);
        this.analyser.connect(ctx.destination);

        // 真实录音环境音：单个 audio 元素 + MediaElementSource
        try {
          const el = new root.Audio();
          el.loop = true;
          el.preload = 'none';
          el.volume = 1;
          this.media = el;
          this.mediaSrc = ctx.createMediaElementSource(el);
          this.mediaSrc.connect(this.sceneGain);
        } catch (e) { this.media = null; }

        this.bufs.white = this.makeNoise(4, 'white');
        this.bufs.pink = this.makeNoise(4, 'pink');
        this.bufs.brown = this.makeNoise(4, 'brown');
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(function () {});
      this.preloadSfx();
      return true;
    },

    /* 后台/锁屏时挂起音频图，回来再唤醒（省电，不占 CPU） */
    sleepCtx: function () {
      if (this.ctx && this.ctx.state === 'running') { try { this.ctx.suspend(); } catch (e) {} }
    },
    wakeCtx: function () {
      if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
    },

    now: function () { return this.ctx ? this.ctx.currentTime : 0; },

    /* 预取角色音效（首帧空闲时拉，不阻塞交互） */
    preloadSfx: function () {
      if (this.sfxLoading || !this.ctx) return;
      this.sfxLoading = true;
      const self = this;
      const ver = (root.ONUW && root.ONUW.APP_VER) || '';
      const qv = ver ? ('?v=' + encodeURIComponent(ver)) : '';
      Object.keys(SFX_FILES).forEach(function (k) {
        fetch('rolesfx/' + SFX_FILES[k] + qv)
          .then(function (r) { return r.ok ? r.arrayBuffer() : null; })
          .then(function (b) { if (!b) return; return self.ctx.decodeAudioData(b); })
          .then(function (buf) { if (buf) self.sfxBuf[k] = buf; })
          .catch(function () {});
      });
    },

    /* 播一条录好的角色音效；mul 为单次增益倍数（1 = 走 sfx 总线 0.55；角色成片开场用 1.6 ≈ 0.92 档）
       返回时长(ms)，供调用方等它播完再开口；0 = 没播成 */
    playSfx: function (id, mul) {
      const buf = this.sfxBuf[id];
      if (!buf || !this.ctx || this.bedMuted) return 0;
      try {
        const s = this.ctx.createBufferSource();
        s.buffer = buf;
        if (mul && mul !== 1) {
          const g = this.ctx.createGain();
          g.gain.value = mul;
          s.connect(g); g.connect(this.sfxGain);
        } else {
          s.connect(this.sfxGain);
        }
        s.start();
        return Math.max(1, Math.round(buf.duration * 1000));
      } catch (e) { return 0; }
    },

    makeNoise: function (sec, type) {
      const len = Math.floor(this.ctx.sampleRate * sec);
      const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, last = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          if (type === 'white') {
            d[i] = w * 0.6;
          } else if (type === 'pink') {
            b0 = 0.997 * b0 + w * 0.03;
            b1 = 0.985 * b1 + w * 0.038;
            b2 = 0.95 * b2 + w * 0.055;
            b3 = 0.86 * b3 + w * 0.08;
            d[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + w * 0.12) * 1.6));
          } else {
            last = (last + 0.02 * w) / 1.02;
            d[i] = Math.max(-1, Math.min(1, last * 3.2 + w * 0.04));
          }
        }
      }
      return buf;
    },

    setMuted: function (m) {
      this.muted = !!m;
      if (this.ctx && this.master) {
        this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.now(), 0.05);
      }
      if (m && this.ctx) this.stopBed();
    },

    setLevels: function (lv) {
      Object.keys(lv).forEach(function (k) {
        if (Audio.levels[k] !== undefined) Audio.levels[k] = lv[k];
      }, this);
      const pv = this.pack && this.pack.previewAudio;
      if (pv) { try { pv.volume = Math.max(0, Math.min(1, this.levels.voice || 1)); } catch (e) {} }
      if (!this.ctx) return;
      const n = this.now();
      this.ambGain.gain.setTargetAtTime(AMB_BASE * this.levels.amb, n, 0.08);
      this.foleyGain.gain.setTargetAtTime(0.36 * this.levels.foley, n, 0.08);
      this.sfxGain.gain.setTargetAtTime(0.55 * this.levels.sfx, n, 0.08);
    },

    /* 人声闪避已取消（2026-12-13 用户要求）：
       播报期间不再压低环境音与角色音效，全程按设置里的强度走。
       接口保留（调用点多），但只记录状态、不动增益。 */
    duck: function (on) {
      this.ducked = !!on;
      clearTimeout(this._duckTimer);
      if (!this.ctx) return;
      const n = this.now();
      /* 目标值没变就别重复调度，省掉每句播报一次的增益写入 */
      const a0 = AMB_BASE * this.levels.amb;
      const f0 = 0.36 * this.levels.foley;
      const s0 = 0.55 * this.levels.sfx;
      const key = a0 + '/' + f0 + '/' + s0;
      if (this._gainKey === key) return;
      this._gainKey = key;
      this.ambGain.gain.cancelScheduledValues(n);
      this.foleyGain.gain.cancelScheduledValues(n);
      this.sfxGain.gain.cancelScheduledValues(n);
      this.ambGain.gain.setTargetAtTime(AMB_BASE * this.levels.amb, n, 0.2);
      this.foleyGain.gain.setTargetAtTime(0.36 * this.levels.foley, n, 0.2);
      this.sfxGain.gain.setTargetAtTime(0.55 * this.levels.sfx, n, 0.2);
    },

    /* ---------------------------- 持续环境层 ---------------------------- */
    startAmbience: function (sceneId) {
      if (!this.ensure() || this.muted) return;
      this.scenePreview = false;
      clearTimeout(this.previewTimer);
      this.running = true;
      if (sceneId) this.scene = sceneId;
      this.playScene();
      this.scheduleFoley();
    },

    /* 配板页点场景芯片时的即时试听：起播后 9 秒自动淡出，被正式播报接管则转常驻 */
    previewScene: function (sceneId) {
      const self = this;
      if (!this.ensure()) return false;
      if (this.muted || this.bedMuted) return false;
      this.scene = sceneId;
      this.running = true;
      this.bedPaused = false;
      this.playScene();
      this.scenePreview = true;
      clearTimeout(this.previewTimer);
      this.previewTimer = setTimeout(function () {
        if (!self.scenePreview) return;
        self.scenePreview = false;
        self.stopAmbience();
      }, 9000);
      return true;
    },

    /* 暂停：白噪音与拟音一起停，人声由调用方 cancel */
    pauseBed: function () {
      this.bedPaused = true;
      clearTimeout(this.foleyTimer);
      if (this.media) { try { this.media.pause(); } catch (e) {} }
      const n = this.now();
      if (this.sceneGain) {
        this.sceneGain.gain.cancelScheduledValues(n);
        this.sceneGain.gain.setTargetAtTime(0.0001, n, 0.12);
      }
    },

    resumeBed: function () {
      this.bedPaused = false;
      if (!this.running || this.bedMuted) return;
      this.playScene();
      this.scheduleFoley();
    },

    /* 屏蔽白噪音与音效（只留人声播报） */
    setBedMute: function (on) {
      this.bedMuted = !!on;
      if (on) {
        clearTimeout(this.foleyTimer);
        if (this.media) { try { this.media.pause(); } catch (e) {} }
      } else if (this.running && !this.bedPaused) {
        this.playScene();
        this.scheduleFoley();
      }
    },

    stopAmbience: function () {
      this.scenePreview = false;
      clearTimeout(this.previewTimer);
      this.running = false;
      clearTimeout(this.foleyTimer);
      if (this.media) { try { this.media.pause(); } catch (e) {} }
      const n = this.now();
      if (this.sceneGain) {
        this.sceneGain.gain.cancelScheduledValues(n);
        this.sceneGain.gain.setTargetAtTime(0.0001, n, 0.2);
      }
    },

    scenes: SCENES,
    sceneName: function (id, lang) {
      const s = SCENES.find(function (x) { return x.id === id; }) || SCENES[0];
      return lang === 'en' ? s.en : s.zh;
    },

    playScene: function () {
      if (!this.media || !this.sceneGain) return;
      const want = SCENES.find(function (x) { return x.id === Audio.scene; }) || SCENES[0];
      const n = this.now();
      const cur = this.media.dataset.scene;
      if (cur === want.id) {
        if (this.media.paused) {
          const p = this.media.play();
          if (p && p.catch) p.catch(function () {});
          this.sceneGain.gain.cancelScheduledValues(n);
          this.sceneGain.gain.setTargetAtTime(1, n, 0.4);
        }
        return;
      }
      this.media.src = want.file;
      this.media.dataset.scene = want.id;
      const p = this.media.play();
      if (p && p.catch) p.catch(function () {});
      this.sceneGain.gain.cancelScheduledValues(n);
      this.sceneGain.gain.setValueAtTime(0.0001, n);
      this.sceneGain.gain.setTargetAtTime(1, n, 0.5);
    },

    /* 切换场景：旧声先淡出再换源，避免两段声叠在一起 */
    setScene: function (id, opts) {
      const want = SCENES.find(function (x) { return x.id === id; }) || SCENES[0];
      this.scene = want.id;
      if (!this.ctx || !this.media) return;
      if (this.media.dataset.scene === want.id && !this.media.paused) return;
      const fade = (opts && opts.fade) || 0.35;
      const n = this.now();
      this.sceneGain.gain.cancelScheduledValues(n);
      this.sceneGain.gain.setTargetAtTime(0.0001, n, fade / 2);
      clearTimeout(this.sceneTimer);
      const self = this;
      this.sceneTimer = setTimeout(function () {
        if (!self.media) return;
        self.media.src = want.file;
        self.media.dataset.scene = want.id;
        if (self.running) {
          const p = self.media.play();
          if (p && p.catch) p.catch(function () {});
        }
        const t = self.now();
        self.sceneGain.gain.cancelScheduledValues(t);
        self.sceneGain.gain.setValueAtTime(0.0001, t);
        self.sceneGain.gain.setTargetAtTime(1, t, fade);
      }, fade * 1000 + 60);
    },

    startBed: function () { this.stopBed(); },
    _legacyStartBed: function () {
      this.stopBed();
      if (!this.ctx) return;
      const ctx = this.ctx, n = ctx.currentTime;

      // 低频房间底噪（褐噪声）
      const b = ctx.createBufferSource();
      b.buffer = this.bufs.brown; b.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.7;
      const g1 = ctx.createGain(); g1.gain.value = 0.55;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
      const lg = ctx.createGain(); lg.gain.value = 0.16;
      lfo.connect(lg).connect(g1.gain);
      b.connect(lp).connect(g1).connect(this.ambGain);
      b.start(n); lfo.start(n);

      // 极轻的高频“空气感”，掩盖桌面摩擦
      const w = ctx.createBufferSource();
      w.buffer = this.bufs.pink; w.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
      const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 7200;
      const g2 = ctx.createGain(); g2.gain.value = 0.09;
      w.connect(hp).connect(lp2).connect(g2).connect(this.ambGain);
      w.start(n);

      this.bed = [b, lfo, w];
    },

    stopBed: function () {
      this.bed.forEach(function (x) { try { x.stop(); } catch (e) {} });
      this.bed = [];
    },

    /* ---------------------------- 拟音（每类 3–5 变体） ---------------------------- */
    scheduleFoley: function () {
      const self = this;
      clearTimeout(this.foleyTimer);
      if (!this.running) return;
      const base = 3600 + Math.random() * 6200;
      const burst = Math.random() < 0.18 ? 500 + Math.random() * 900 : 0;
      const delay = base + burst;
      this.foleyTimer = setTimeout(function () {
        if (!self.running || self.muted) { self.scheduleFoley(); return; }
        if (!self.ducked) self.foley();
        self.scheduleFoley();
      }, delay);
    },

    foley: function (type) {
      if (!this.ensure() || this.muted) return;
      const ctx = this.ctx, n = ctx.currentTime;
      const pool = ['page', 'page', 'steps', 'whisper', 'knock'];
      let pick = type;
      if (!pick) {
        do { pick = pool[Math.floor(Math.random() * pool.length)]; }
        while (pick === this.lastFoley && Math.random() < 0.7);
      }
      this.lastFoley = pick;
      const pan = Math.random() * 1.5 - 0.75;
      const dest = this.foleyGain;

      const burst = function (freq, q, t0, dur, vol, panv, sweepTo) {
        const s = ctx.createBufferSource();
        s.buffer = ctx.buffers ? ctx.buffers.white : null;
        s.buffer = Audio.bufs.white;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.Q.value = q;
        bp.frequency.setValueAtTime(freq, n + t0);
        if (sweepTo) bp.frequency.exponentialRampToValueAtTime(sweepTo, n + t0 + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, n + t0);
        g.gain.linearRampToValueAtTime(vol, n + t0 + Math.min(0.05, dur * 0.4));
        g.gain.exponentialRampToValueAtTime(0.0001, n + t0 + dur);
        const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (p) { p.pan.value = Math.max(-0.8, Math.min(0.8, panv)); s.connect(bp).connect(g).connect(p).connect(dest); }
        else { s.connect(bp).connect(g).connect(dest); }
        s.start(n + t0, Math.random() * 2, dur + 0.05);
      };

      const thud = function (f1, f2, t0, dur, vol, panv) {
        const o = ctx.createOscillator(); o.type = 'triangle';
        o.frequency.setValueAtTime(f1, n + t0);
        o.frequency.exponentialRampToValueAtTime(f2, n + t0 + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, n + t0);
        g.gain.linearRampToValueAtTime(vol, n + t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, n + t0 + dur);
        const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (p) { p.pan.value = Math.max(-0.8, Math.min(0.8, panv)); o.connect(g).connect(p).connect(dest); }
        else o.connect(g).connect(dest);
        o.start(n + t0); o.stop(n + t0 + dur + 0.02);
      };

      if (pick === 'page') {
        const v = Math.floor(Math.random() * 4);
        const cfg = [
          { count: 3, gap: 0.1, f: 1600, to: 3400, dur: 0.14, q: 1.3, vol: 0.5 },
          { count: 2, gap: 0.16, f: 2200, to: 4200, dur: 0.1, q: 1.8, vol: 0.42 },
          { count: 4, gap: 0.07, f: 1200, to: 2600, dur: 0.18, q: 1.1, vol: 0.46 },
          { count: 3, gap: 0.13, f: 2600, to: 5200, dur: 0.08, q: 2.2, vol: 0.38 }
        ][v];
        for (let i = 0; i < cfg.count; i++) {
          burst(cfg.f, cfg.q, i * cfg.gap, cfg.dur, cfg.vol * (0.85 + Math.random() * 0.3),
            pan + (i % 2 ? 0.12 : -0.1), cfg.to);
        }
      } else if (pick === 'steps') {
        const v = Math.floor(Math.random() * 4);
        const cfg = [
          { count: 3, gap: 0.36, f1: 190, f2: 66, vol: 0.34 },
          { count: 4, gap: 0.29, f1: 160, f2: 58, vol: 0.3 },
          { count: 2, gap: 0.46, f1: 210, f2: 72, vol: 0.38 },
          { count: 5, gap: 0.24, f1: 175, f2: 62, vol: 0.26 }
        ][v];
        for (let i = 0; i < cfg.count; i++) {
          thud(cfg.f1 - i * 6, cfg.f2, i * cfg.gap, 0.14, cfg.vol, pan + i * 0.16);
          if (Math.random() < 0.5) burst(900, 3, i * cfg.gap + 0.02, 0.05, 0.1, pan + i * 0.16);
        }
      } else if (pick === 'whisper') {
        const v = Math.floor(Math.random() * 4);
        const cfg = [
          { f: 900, to: 1500, q: 5, dur: 0.9, vol: 0.22 },
          { f: 1200, to: 900, q: 6, dur: 1.1, vol: 0.18 },
          { f: 700, to: 1300, q: 4, dur: 0.7, vol: 0.2 },
          { f: 1500, to: 1100, q: 7, dur: 1.3, vol: 0.16 }
        ][v];
        burst(cfg.f, cfg.q, 0, cfg.dur, cfg.vol, pan, cfg.to);
        if (Math.random() < 0.4) burst(cfg.f * 1.1, cfg.q, 0.35, cfg.dur * 0.7, cfg.vol * 0.7, -pan, cfg.to);
      } else if (pick === 'knock') {
        const v = Math.floor(Math.random() * 3);
        const cfg = [{ n: 1 }, { n: 2 }, { n: 3 }][v];
        for (let i = 0; i < cfg.n; i++) {
          thud(430, 170, i * 0.15, 0.07, 0.3, pan);
          burst(1800, 4, i * 0.15, 0.04, 0.14, pan);
        }
      }
    },

    /* ---------------------------- 关键音效 ---------------------------- */
    /* 返回时长(ms)：命中录好的 rolesfx 时 >0；合成音/未加载/静音时 0 */
    sting: function (name, mul) {
      if (!this.ensure() || this.muted || this.bedMuted) return 0;
      const sfxMs = this.playSfx(name, mul);
      if (sfxMs) return sfxMs;
      const ctx = this.ctx, n = ctx.currentTime, out = this.sfxGain;
      const tone = function (type, f1, f2, t0, dur, vol, dest) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f1, n + t0);
        if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(18, f2), n + t0 + dur);
        g.gain.setValueAtTime(0.0001, n + t0);
        g.gain.linearRampToValueAtTime(vol, n + t0 + Math.min(0.05, dur * 0.3));
        g.gain.exponentialRampToValueAtTime(0.0001, n + t0 + dur);
        o.connect(g).connect(dest || out);
        o.start(n + t0); o.stop(n + t0 + dur + 0.05);
        return o;
      };
      const noise = function (freq, q, t0, dur, vol, sweepTo) {
        const s = ctx.createBufferSource(); s.buffer = Audio.bufs.white;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
        bp.frequency.setValueAtTime(freq, n + t0);
        if (sweepTo) bp.frequency.exponentialRampToValueAtTime(sweepTo, n + t0 + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, n + t0);
        g.gain.linearRampToValueAtTime(vol, n + t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, n + t0 + dur);
        s.connect(bp).connect(g).connect(out);
        s.start(n + t0, Math.random() * 2, dur + 0.05);
      };

      switch (name) {
        case 'nightfall':
          tone('sine', 120, 42, 0, 1.8, 0.4);
          noise(600, 1.2, 0, 1.6, 0.18, 260);
          break;
        case 'werewolf': {
          // 双声部狼嚎：滑音 + 颤音 + 共振峰
          [0, 0.35].forEach(function (off, idx) {
            const o = ctx.createOscillator(), vib = ctx.createOscillator(), vg = ctx.createGain();
            o.type = idx ? 'triangle' : 'sawtooth';
            vib.frequency.value = 5.5 + idx; vg.gain.value = 14 + idx * 6;
            vib.connect(vg).connect(o.frequency);
            const base = idx ? 300 : 210;
            o.frequency.setValueAtTime(base, n + off);
            o.frequency.exponentialRampToValueAtTime(base * 2.3, n + off + 0.5);
            o.frequency.exponentialRampToValueAtTime(base * 1.15, n + off + 1.5);
            const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2.4;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, n + off);
            g.gain.linearRampToValueAtTime(0.34, n + off + 0.28);
            g.gain.exponentialRampToValueAtTime(0.0001, n + off + 1.55);
            o.connect(bp).connect(g).connect(out);
            o.start(n + off); vib.start(n + off);
            o.stop(n + off + 1.6); vib.stop(n + off + 1.6);
          });
          break;
        }
        case 'minion':
          [0, 0.14, 0.3].forEach(function (off, i) { tone('sawtooth', 210 - i * 18, 138, off, 0.13, 0.3); });
          noise(3200, 4, 0.4, 0.24, 0.3);
          break;
        case 'mason':
          [0, 0.24].forEach(function (off) { tone('triangle', 300, 96, off, 0.16, 0.42); });
          break;
        case 'seer':
          [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
            tone('sine', f, f, i * 0.065, 0.7, 0.2);
          });
          break;
        case 'robber':
          noise(3600, 3, 0, 0.17, 0.36, 900);
          [2200, 2637, 3136, 2793].forEach(function (f, i) { tone('sine', f, f, 0.14 + i * 0.08, 0.26, 0.22); });
          break;
        case 'troublemaker':
          [520, 620, 740, 580, 820].forEach(function (f, i) { tone('sawtooth', f, f * 0.7, i * 0.1, 0.1, 0.26); });
          noise(2400, 1.8, 0.5, 0.14, 0.38);
          break;
        case 'drunk':
          tone('sine', 1860, 1760, 0, 0.4, 0.24);
          tone('sawtooth', 165, 92, 0.26, 0.24, 0.28);
          break;
        case 'insomniac':
          tone('triangle', 1400, 380, 0, 0.06, 0.2);
          tone('triangle', 1000, 300, 0.34, 0.06, 0.2);
          noise(620, 2.2, 0.18, 0.55, 0.16);
          break;
        case 'doppelganger': {
          const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
          lfo.frequency.value = 7; lg.gain.value = 34;
          lfo.connect(lg).connect(o.frequency);
          o.frequency.setValueAtTime(460, n);
          o.frequency.linearRampToValueAtTime(880, n + 0.8);
          g.gain.setValueAtTime(0.0001, n);
          g.gain.linearRampToValueAtTime(0.24, n + 0.2);
          g.gain.exponentialRampToValueAtTime(0.0001, n + 0.95);
          o.connect(g).connect(out);
          o.start(n); lfo.start(n); o.stop(n + 1); lfo.stop(n + 1);
          break;
        }
        case 'dawn':
          // 钟：非谐波分音 + 长衰减
          [1, 2.02, 2.98, 4.1, 5.4].forEach(function (m, i) {
            tone('sine', 196 * m, 196 * m, 0, 2.6 - i * 0.25, 0.16 / (i + 1));
          });
          [392, 523.25, 659.25].forEach(function (f, i) { tone('triangle', f, f, 0.1 + i * 0.03, 2.2, 0.07); });
          break;
        case 'vote':
          [0, 0.18].forEach(function (off) { tone('triangle', 260, 90, off, 0.12, 0.4); });
          noise(1400, 3, 0, 0.06, 0.2);
          break;
        case 'win_good':
          [392, 493.88, 587.33, 783.99].forEach(function (f, i) { tone('triangle', f, f, i * 0.11, 1.6, 0.16); });
          break;
        case 'win_wolf':
          [110, 164.81, 220, 329.63].forEach(function (f, i) { tone('sawtooth', f, f * 0.995, i * 0.14, 1.8, 0.13); });
          tone('sine', 55, 40, 0, 2.4, 0.3);
          break;
        case 'win_tanner':
          [440, 466.16, 622.25].forEach(function (f, i) { tone('sawtooth', f, f * 1.02, i * 0.12, 1.5, 0.12); });
          break;
        case 'tab':
          tone('sine', 880, 1320, 0, 0.06, 0.12);
          break;
        case 'confirm':
          tone('triangle', 660, 990, 0, 0.1, 0.14);
          break;
        case 'deny':
          tone('square', 220, 160, 0, 0.14, 0.1);
          break;
      }
      return 0;
    },

    /* 环境音试听（设置页） */
    testMix: function () {
      const self = this;
      if (!this.ensure()) return;
      this.startAmbience();
      this.sting('seer');
      setTimeout(function () { self.foley('page'); }, 500);
      setTimeout(function () { self.foley('steps'); }, 1500);
      setTimeout(function () { self.foley('whisper'); }, 2600);
    }
  };

  /* =========================================================================
     人声：Web Speech API 封装
     - 中英双语，优先挑选本机高质量语音
     - 长句切分，规避 iOS 单次播报截断
     - 看门狗兜底，onend 不触发也不会卡住流程
     ========================================================================= */
  const Voice = {
    supported: typeof root.speechSynthesis !== 'undefined' && typeof root.SpeechSynthesisUtterance !== 'undefined',
    enabled: true,
    rate: 1,
    voices: [],
    picked: { zh: null, en: null },
    speaking: false,
    token: 0,
    /* 内置音色包：voice/<id>.json 清单 + voice/<id>/<md5>.mp3 */
    pack: { id: null, lines: null, ready: false, audio: null, token: 0, loading: null, loadingId: null, previewAudio: null },
    /* 角色台词成片：quotes/<lang>/<roleId>.mp3（音效 + 角色自己的配音），与旁白音色包相互独立 */
    quote: { audio: null, token: 0, bad: { troublemaker: 1 }, playing: false, current: null },  /* 捣蛋鬼本轮跳过：直接走旁白音色回落，不发 404 */
    manifests: {},   /* 全部音色的清单，启动时预取，切换音色时可同步出声 */

    init: function () {
      if (!this.supported) return;
      const self = this;
      const load = function () {
        try { self.voices = root.speechSynthesis.getVoices() || []; } catch (e) { self.voices = []; }
        self.picked.zh = self.pick('zh');
        self.picked.en = self.pick('en');
      };
      load();
      if (typeof root.speechSynthesis.onvoiceschanged !== 'undefined') {
        root.speechSynthesis.onvoiceschanged = load;
      }
      setTimeout(load, 300);
      setTimeout(load, 1200);
      setTimeout(load, 2500);
      // iOS 静音键 / 首次交互解锁
      root.addEventListener('pointerdown', function once() {
        self.prime();
        root.removeEventListener('pointerdown', once);
      }, { once: true });
    },

    prime: function () {
      if (!this.supported) return;
      try {
        const u = new root.SpeechSynthesisUtterance(' ');
        u.volume = 0.01;
        u.lang = 'zh-CN';
        root.speechSynthesis.speak(u);
        setTimeout(function () { try { root.speechSynthesis.cancel(); } catch (e) {} }, 120);
      } catch (e) {}
    },

    pick: function (lang) {
      const list = this.voices || [];
      if (!list.length) return null;
      const zhNames = ['xiaoxiao', 'xiaoyi', 'yunxi', 'yunyang', 'huihui', 'tingting', 'meijia', 'sinji', 'li-mu', 'google 普通话', 'chinese'];
      const enNames = ['samantha', 'aria', 'jenny', 'daniel', 'alex', 'google us english', 'english (america)', 'zira', 'david'];
      const pref = lang === 'zh' ? zhNames : enNames;
      const byLang = list.filter(function (v) {
        const l = (v.lang || '').toLowerCase().replace('_', '-');
        return lang === 'zh' ? l.indexOf('zh') === 0 : l.indexOf('en') === 0;
      });
      if (!byLang.length) return null;
      for (let i = 0; i < pref.length; i++) {
        const hit = byLang.find(function (v) { return (v.name || '').toLowerCase().indexOf(pref[i]) > -1; });
        if (hit) return hit;
      }
      const local = byLang.find(function (v) { return v.localService; });
      return local || byLang[0];
    },

    hasVoiceFor: function (lang) {
      return !!this.pick(lang);
    },

    /* ---------------- 内置音色包 ---------------- */
    /* 预取所有音色的清单（每个约 2KB）：切换音色时不用等网络，可在点击同一帧出声 */
    prefetchManifests: function (ids) {
      const self = this;
      const list = ids || [];
      return Promise.all(list.map(function (id) {
        if (self.manifests[id]) return Promise.resolve(true);
        return root.fetch('voice/' + id + '.json', { cache: 'no-cache' })
          .then(function (r) { if (!r.ok) throw new Error('404'); return r.json(); })
          .then(function (j) { self.manifests[id] = j.lines || {}; return true; })
          .catch(function () { return false; });
      }));
    },

    loadPack: function (id) {
      const p = this.pack;
      if (p.id === id && p.ready) return Promise.resolve(true);
      if (p.loading && p.loadingId === id) return p.loading;
      p.id = id;
      p.ready = false;
      p.lines = null;
      p.loadingId = id;
      p.loading = root.fetch('voice/' + id + '.json', { cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error('no manifest'); return r.json(); })
        .then(function (j) {
          p.loading = null;
          if (p.id !== id) return false;
          p.lines = j.lines || {};
          p.ready = true;
          return true;
        })
        .catch(function () { p.loading = null; p.ready = false; return false; });
      return p.loading;
    },

    packUrl: function (text) {
      const p = this.pack;
      if (!p.ready || !p.lines) return null;
      const keys = Object.keys(p.lines);
      for (let i = 0; i < keys.length; i++) {
        if (p.lines[keys[i]] === text) return 'voice/' + p.id + '/' + keys[i] + '.mp3';
      }
      return null;
    },

    /* 预取整包，让播报不再等网络；返回 Promise（全部完成或超时） */
    prefetchPack: function (id, progress) {
      const self = this;
      return this.loadPack(id).then(function (ok) {
        if (!ok) return false;
        const keys = Object.keys(self.pack.lines);
        const urls = keys.map(function (k) { return 'voice/' + self.pack.id + '/' + k + '.mp3'; });
        let done = 0;
        const total = urls.length;
        let i = 0;
        const next = function () {
          if (i >= urls.length) return Promise.resolve();
          const slice = urls.slice(i, i + 6);
          i += 6;
          return Promise.all(slice.map(function (u) {
            return root.fetch(u, { cache: 'force-cache' })
              .then(function (r) { return r.ok ? r.blob() : null; })
              .catch(function () { return null; })
              .then(function () {
                done++;
                if (progress) { try { progress(Math.round(done / total * 100)); } catch (e) {} }
              });
          })).then(next);
        };
        return next().then(function () { return true; });
      });
    },

    /* 切音色时的即时试听：只等清单 + 单句，不阻塞整包预取 */
    previewLine: function (id, text) {
      const p = this.pack;
      const lines = (this.manifests && this.manifests[id]) || (p.id === id && p.ready ? p.lines : null);
      if (!lines) return false;
      let url = null;
      const keys = Object.keys(lines);
      for (let i = 0; i < keys.length; i++) {
        if (lines[keys[i]] === text) { url = 'voice/' + id + '/' + keys[i] + '.mp3'; break; }
      }
      if (!url && keys.length) url = 'voice/' + id + '/' + keys[0] + '.mp3';
      if (!url) return false;
      if (!p.previewAudio) {
        p.previewAudio = new root.Audio();
        p.previewAudio.preload = 'auto';
      }
      const a = p.previewAudio;
      try { a.pause(); } catch (e) {}
      try { a.volume = Math.max(0, Math.min(1, Audio.levels.voice || 1)); } catch (e) {}
      a.src = url;
      const pr = a.play();
      if (pr && pr.catch) pr.catch(function () {});
      return true;
    },

    stopPreview: function (release) {
      const a = this.pack.previewAudio;
      if (!a) return;
      try { a.pause(); } catch (e) {}
      if (release) {
        try { a.removeAttribute('src'); a.load(); } catch (e) {}
      }
    },

    /* 播报会话结束时彻底断开音源：避免隐藏/恢复把上一句续上 */
    releasePackAudio: function () {
      const a = this.pack.audio;
      if (!a) return;
      try { a.pause(); } catch (e) {}
      try { a.removeAttribute('src'); a.load(); } catch (e) {}
    },

    /* 返回 Promise 表示用音色包播完；null 表示包不可用，交给系统语音 */
    playPack: function (text, opts) {
      const p = this.pack;
      const lang = opts && opts.lang === 'en' ? 'en' : 'zh';
      if (lang !== 'zh') return null;
      const url = this.packUrl(text);
      if (!url) return null;

      const self = this;
      this.stopPreview();
      if (!p.audio) {
        p.audio = new root.Audio();
        p.audio.preload = 'auto';
      }
      const a = p.audio;
      const myToken = ++p.token;
      this.speaking = true;
      Audio.duck(true);

      return new Promise(function (resolve) {
        let settled = false;
        let guard = null;
        const finish = function () {
          if (settled) return;
          settled = true;
          clearTimeout(guard);
          a.onended = null;
          a.onerror = null;
          if (myToken === p.token) {
            self.speaking = false;
            Audio.duck(false);
          }
          resolve();
        };
        a.onended = finish;
        a.onerror = finish;
        try { a.volume = Math.max(0, Math.min(1, (Audio.levels.voice || 1) * ((opts && opts.volume) || 1))); } catch (e) {}
        a.src = url;
        guard = setTimeout(finish, 30000);
        const pr = a.play();
        if (pr && pr.catch) pr.catch(finish);
      });
    },

    chunk: function (text, lang) {
      const raw = String(text || '').trim();
      if (!raw) return [];
      const parts = raw.split(/(?<=[。！？!?；;])\s*/).filter(function (s) { return s.trim(); });
      const out = [];
      const limit = lang === 'zh' ? 70 : 150;
      parts.forEach(function (p) {
        if (p.length <= limit) { out.push(p); return; }
        let rest = p;
        while (rest.length > limit) {
          let cut = limit;
          const idx = rest.lastIndexOf('，', limit);
          if (idx > limit * 0.5) cut = idx + 1;
          else {
            const sp = rest.lastIndexOf(' ', limit);
            if (sp > limit * 0.6) cut = sp + 1;
          }
          out.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
        if (rest.trim()) out.push(rest);
      });
      return out;
    },

    estimate: function (text, lang, rate) {
      const t = String(text || '');
      const r = rate || this.rate || 1;
      const perSec = lang === 'zh' ? 5.2 : 13.5;
      return Math.max(700, (t.length / perSec / r) * 1000 + 420);
    },

    cancel: function () {
      this.token++;
      this.pack.token++;
      this.quote.token++;
      this.speaking = false;
      Audio.duck(false);
      this.releasePackAudio();
      this.releaseQuoteAudio();
      /* 每次取消/重开都允许重试（只保留捣蛋鬼的永久跳过） */
      this.quote.bad = { troublemaker: 1 };
      this.stopPreview(true);
      if (this.supported) { try { root.speechSynthesis.cancel(); } catch (e) {} }
    },

    /* 释放台词音源并停声（退出/取消/播完时调用，防止切后台回来把上一句重播） */
    releaseQuoteAudio: function () {
      const a = this.quote.audio;
      this.quote.playing = false;
      this.quote.current = null;
      if (!a) return;
      try { a.pause(); } catch (e) {}
      try { a.removeAttribute('src'); a.load(); } catch (e) {}
    },

    /* 角色台词成片：quotes/<lang>/<roleId>.mp3（拟声词音效 + 角色自己的配音）
       返回 Promise<'ok' | 'missing' | 'stale'>；null = 当前不该播（语音关闭 / 静音 / 已确认缺片） */
    sayQuote: function (roleId, lang, opts) {
      if (!roleId) return null;
      const q = this.quote;
      if (!this.enabled || Audio.muted) return null;
      if (q.bad[roleId]) return null;
      const self = this;
      const l = lang === 'en' ? 'en' : 'zh';
      const a = q.audio || (q.audio = new root.Audio());
      a.preload = 'auto';
      const myToken = ++q.token;
      this.stopPreview();
      if (this.pack.audio && !this.pack.audio.paused) { try { this.pack.audio.pause(); } catch (e) {} }
      this.speaking = true;
      Audio.duck(true);
      q.playing = true;
      q.current = roleId;
      return new Promise(function (resolve) {
        let settled = false;
        let guard = null;
        const finish = function (status) {
          if (settled) return;
          settled = true;
          clearTimeout(guard);
          a.onended = null;
          a.onerror = null;
          const mine = (myToken === q.token);
          if (mine) {
            self.speaking = false;
            Audio.duck(false);
            q.playing = false;
            q.current = null;
            /* 播完立刻拆音源：同 releasePackAudio 的教训，避免隐藏/恢复把上一句续上 */
            try { a.removeAttribute('src'); a.load(); } catch (e) {}
            resolve(status);
          } else {
            resolve('stale');
          }
        };
        a.onended = function () { finish('ok'); };
        /* 真·加载失败（404/解码错）才把角色记为缺片；自动播放被拒等瞬时问题不拉黑 */ 
        a.onerror = function () { q.bad[roleId] = 1; finish('missing'); };
        try {
          a.volume = Math.max(0, Math.min(1, (Audio.levels.voice || 1) * ((opts && opts.volume) || 1)));
        } catch (e) {}
        /* 带版本号：旧版缓存（旧 SW cache-first / 浏览器 HTTP 启发式缓存）里按无参 URL 存的旧声线不会被命中 */
        /* 注意：APP_VER 挂在 ONUW 顶层（不是 ONUW.Data）——v1.0.19/1.0.20 这里取错了路径，导致 ?v= 从未拼上 */
        const ver = (root.ONUW && (root.ONUW.APP_VER || (root.ONUW.Data && root.ONUW.Data.APP_VER))) || '';
        a.src = 'quotes/' + l + '/' + roleId + '.mp3' + (ver ? '?v=' + encodeURIComponent(ver) : '');
        guard = setTimeout(function () { finish('ok'); }, 12000);
        const pr = a.play();
        if (pr && pr.catch) pr.catch(function () { finish('missing'); });
      });
    },

    /* 返回 Promise：播完 / 兜底超时后 resolve */
    say: function (text, opts) {
      const self = this;
      opts = opts || {};
      const lang = opts.lang === 'en' ? 'en' : 'zh';
      const textStr = String(text || '').trim();
      if (!textStr) return Promise.resolve();
      const rate = opts.rate || this.rate || 1;
      const pitch = opts.pitch === undefined ? 0.95 : opts.pitch;

      if (!this.enabled || Audio.muted) {
        Audio.duck(false);
        return new Promise(function (res) { setTimeout(res, Math.min(2600, self.estimate(textStr, lang, rate) * 0.55)); });
      }

      /* 1) 内置音色包优先（已下载则离线可播，不受系统语音差异影响） */
      const viaPack = this.playPack(textStr, opts);
      if (viaPack) return viaPack;

      if (!this.supported) {
        Audio.duck(false);
        return new Promise(function (res) { setTimeout(res, Math.min(3200, self.estimate(textStr, lang, rate) * 0.8)); });
      }

      const voice = this.picked[lang];
      if (!voice) {
        // 无对应语音包：字幕模式，仍按语速给足阅读时间
        return new Promise(function (res) { setTimeout(res, Math.min(3200, self.estimate(textStr, lang, rate) * 0.8)); });
      }

      const chunks = this.chunk(textStr, lang);
      const myToken = ++this.token;
      this.speaking = true;
      Audio.duck(true);

      return new Promise(function (resolve) {
        let idx = 0;
        let finished = false;
        let guard = null;

        const done = function () {
          if (finished) return;
          finished = true;
          clearTimeout(guard);
          if (myToken === self.token) {
            self.speaking = false;
            Audio.duck(false);
          }
          resolve();
        };

        const speakNext = function () {
          if (finished) return;
          try {
            if (myToken !== self.token) { done(); return; }
            if (idx >= chunks.length) { done(); return; }
            const part = chunks[idx++];
            let u;
            try {
              u = new root.SpeechSynthesisUtterance(part);
            } catch (e) { done(); return; }

            // 个别浏览器（含 iOS 语音包切换后）对 voice/pitch 赋值会抛错。
            // 必须逐项隔离：voice 失败不能连带丢掉语速与音量，否则设置静默失效。
            try { u.lang = lang === 'zh' ? 'zh-CN' : 'en-US'; } catch (e) {}
            if (voice) { try { u.voice = voice; } catch (e) {} }
            try { u.pitch = pitch; } catch (e) {}
            try { u.rate = Math.max(0.5, Math.min(1.8, Number(rate) || 1)); } catch (e) {}
            try { u.volume = Math.max(0, Math.min(1, (Audio.levels.voice || 1) * (opts.volume || 1))); } catch (e) {}

            let advanced = false;
            const advance = function () {
              if (advanced) return;
              advanced = true;
              clearTimeout(guard);
              setTimeout(speakNext, 55);
            };
            u.onend = advance;
            u.onerror = advance;

            const est = self.estimate(part, lang, rate);
            guard = setTimeout(advance, est * 1.7 + 900);

            try { root.speechSynthesis.speak(u); } catch (e) { advance(); }
            // iOS: 偶尔需要 resume 才会真正开口
            if (root.speechSynthesis.paused) { try { root.speechSynthesis.resume(); } catch (e) {} }
          } catch (e) {
            done();
          }
        };

        try { root.speechSynthesis.cancel(); } catch (e) {}
        setTimeout(speakNext, 90);
      });
    },

    pause: function () {
      if (this.pack.audio && !this.pack.audio.paused) { try { this.pack.audio.pause(); } catch (e) {} }
      const qa = this.quote.audio;
      if (qa && !qa.paused) { try { qa.pause(); } catch (e) {} }
      if (this.supported) { try { root.speechSynthesis.pause(); } catch (e) {} }
    },
    resume: function () {
      /* 关键：只有仍在播报会话中（speaking）才续播；
         已退出播报 / 回到配板时 speaking=false，绝不能把上一句播出来 */
      if (!this.speaking) return;
      if (this.pack.audio && this.pack.audio.paused && this.pack.audio.currentSrc) {
        const pr = this.pack.audio.play(); if (pr && pr.catch) pr.catch(function () {});
      }
      const qa = this.quote.audio;
      if (qa && qa.paused && qa.currentSrc) {
        const pr = qa.play(); if (pr && pr.catch) pr.catch(function () {});
      }
      if (this.supported) { try { root.speechSynthesis.resume(); } catch (e) {} }
    },
    stop: function () { this.cancel(); }
  };

  root.ONUW.Audio = Audio;
  root.ONUW.Voice = Voice;
})(typeof window !== 'undefined' ? window : globalThis);
