/* =========================================================================
   壹夜狼 · 月蚀议会 — 应用层（官方 28 牌版）
   配板 / 发牌 / 17 幕夜晚 / 私密行动 / 两轮发言 / 投票 / 三种胜负
   ========================================================================= */
(function (root) {
  'use strict';

  const D = root.ONUW;
  const E = D.Engine;
  const A = D.Audio;
  const V = D.Voice;
  const Cards = D.Cards;
  const ROLES = D.ROLES;
  const ROLE_MAP = D.ROLE_MAP;

  const $ = function (sel, r) { return (r || document).querySelector(sel); };
  const $$ = function (sel, r) { return Array.prototype.slice.call((r || document).querySelectorAll(sel)); };
  const wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const rand = function (n) { return Math.floor(Math.random() * n); };

  /* ---------- 角色音效落地（v1.0.23）：这 15 个角色的新版音效已装入 rolesfx ----------
     回合开场 A.sting(roleId) 直接播新版成片（单次增益 ×1.6 ≈ 之前的 0.92 档），等它播完旁白再开口；
     之后不再重复播 sayQuote。其余 7 个角色维持旧流程：旧 rolesfx 开场 + 旁白后 sayQuote。 */
  const LANDED_SFX = {
    werewolf: 1, alphawolf: 1, mysticwolf: 1, mason: 1, apprentice: 1, pi: 1, robber: 1,
    witch: 1, idiot: 1, sentinel: 1, insomniac: 1, hunter: 1, cursed: 1, prince: 1, tanner: 1
  };
  const ROLE_CUE_MUL = 1.6;

  const App = {
    lang: 'zh',
    tab: 'setup',
    screen: 'setup',
    players: 6,
    counts: {},
    presetId: 'p6',
    cardsMode: 'current',
    settings: {
      voice: true, rate: 1, waitSec: 7, paceSec: 5, loneWolf: true, showDeck: true,
      amb: 0.5, volVoice: 1, volSfx: 1, volAmb: 0.5, ambScene: 'office',
      voicePack: '05-yunyang'
    },
    mode: null,
    version: null,
    selMode: null,
    selVersion: null,
    game: null,
    flowToken: 0,
    narration: { steps: [], idx: 0, token: 0, paused: false, left: 0, timer: null },
    night: { steps: [], idx: 0, paused: false, inAction: false },
    day: { phase: 'speech', order: [], idx: 0, round: 1, left: 30, running: false, timer: null, freeLeft: 60, start: 0 },
    votes: { idx: 0, cast: {} },
    handoff: { open: false, resolve: null },
    lastResult: null
  };

  const t = function (key) {
    const pack = T[App.lang] || T.zh;
    let v = pack[key];
    if (v === undefined) v = T.zh[key];
    if (v === undefined) return key;
    for (let i = 1; i < arguments.length; i++) {
      v = String(v).replace('{' + (i - 1) + '}', arguments[i]);
    }
    return v;
  };
  const T = D.T;

  /* ---------------------------- 偏好 ---------------------------- */
  const PREF_KEY = 'onuw.eclips.prefs.v6';

  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({
        schema: 2,
        lang: App.lang, players: App.players, counts: App.counts,
        presetId: App.presetId, settings: App.settings
      }));
    } catch (e) {}
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (!raw) return false;
      const p = JSON.parse(raw);
      if (p.lang === 'en' || p.lang === 'zh') App.lang = p.lang;
      if (p.players >= 3 && p.players <= 10) App.players = p.players;
      if (p.counts && typeof p.counts === 'object') {
        const clean = {};
        Object.keys(p.counts).forEach(function (k) {
          if (ROLE_MAP[k]) clean[k] = p.counts[k];
        });
        if (Object.keys(clean).length) App.counts = clean;
      }
      if (p.presetId) App.presetId = p.presetId;
      if (p.settings) Object.keys(App.settings).forEach(function (k) {
        /* schema 2 起：音色不继承旧值，避免老档案把默认锁在别的音色上 */
        if (k === 'voicePack' && p.schema !== 2) return;
        if (p.settings[k] !== undefined) App.settings[k] = p.settings[k];
      });
      return true;
    } catch (e) { return false; }
  }

  function applyPreset(id) {
    const p = presetsNow().find(function (x) { return x.id === id; });
    if (!p) return;
    App.presetId = p.id;
    App.players = p.players;
    const c = {};
    Object.keys(p.counts).forEach(function (k) { c[k] = p.counts[k]; });
    App.counts = c;
  }

  function detectPreset() {
    const hit = presetsNow().find(function (p) {
      if (p.players !== App.players) return false;
      return ROLES.every(function (r) { return (p.counts[r.id] || 0) === (App.counts[r.id] || 0); });
    });
    return hit ? hit.id : null;
  }

  /* ---------------------------- 通用 UI ---------------------------- */
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2500);
  }

  /* 居中确认对话框（替代原生 confirm，保持视觉统一）
     返回 Promise<boolean>：确定 true / 取消或 Esc 或点遮罩 false */
  let dlgResolve = null;
  let dlgPending = null;

  function closeDlg(val) {
    const box = $('#dlg');
    if (!box || box.classList.contains('hidden')) return;
    box.classList.add('hidden');
    document.body.classList.remove('dlg-open');
    const fn = dlgResolve;
    dlgResolve = null;
    dlgPending = null;
    if (val) A.sting('confirm'); else A.sting('tab');
    if (fn) fn(!!val);
  }

  function paintDlg(msg, opts) {
    opts = opts || {};
    $('#dlg-kicker').textContent = opts.kickerKey ? t(opts.kickerKey) : (opts.kicker || t('dlg_kicker'));
    $('#dlg-text').textContent = opts.msgKey ? t(opts.msgKey) : (msg || '');
    $('#dlg-ok').textContent = opts.okKey ? t(opts.okKey) : (opts.ok || t('dlg_ok'));
    $('#dlg-cancel').textContent = opts.cancelKey ? t(opts.cancelKey) : (opts.cancel || t('dlg_cancel'));
  }

  function askConfirm(msg, opts) {
    const box = $('#dlg');
    if (!box) return Promise.resolve(window.confirm(msg));
    paintDlg(msg, opts);
    if (dlgResolve) { const prev = dlgResolve; dlgResolve = null; prev(false); }
    dlgPending = { msg: msg || '', opts: opts || null };
    box.classList.remove('hidden');
    document.body.classList.add('dlg-open');
    /* 默认聚焦取消：避免回车误触「放弃本局」 */
    const safe = $('#dlg-cancel');
    if (safe && safe.focus) { try { safe.focus({ preventScroll: true }); } catch (e) {} }
    return new Promise(function (res) { dlgResolve = res; });
  }

  /* 切换语言时若对话框还开着，就地重写文案 */
  function repaintDlg() {
    if (!dlgPending || $('#dlg').classList.contains('hidden')) return;
    paintDlg(dlgPending.msg, dlgPending.opts);
  }

  function bindDialog() {
    const ok = $('#dlg-ok');
    const cancel = $('#dlg-cancel');
    const box = $('#dlg');
    if (!box) return;
    if (ok) ok.addEventListener('click', function () { closeDlg(true); });
    if (cancel) cancel.addEventListener('click', function () { closeDlg(false); });
    box.addEventListener('click', function (e) { if (e.target === box) closeDlg(false); });
  }

  function showScreen(name) {
    App.screen = name;
    document.body.dataset.screen = name;
    paintMuteAll();
    const ab = $('#btn-abandon');
    if (ab) {
      /* 夜晚与播报页由左上角 X 承担退出，不再叠一个悬浮按钮 */
      const live = ['day', 'vote', 'result'].indexOf(name) > -1;
      ab.classList.toggle('hidden', !live);
    }
    $$('.screen').forEach(function (s) { s.classList.remove('active'); });
    const el = $('#screen-' + name);
    if (el) el.classList.add('active');
    const isTab = ['setup', 'cards', 'rules'].indexOf(name) > -1;
    $('#tabbar').style.display = isTab ? '' : 'none';
    if (isTab) {
      App.tab = name;
      $$('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === name); });
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (name === 'cards') renderGallery();
    if (name === 'rules') renderRules();
  }

  /* ---------------------------- 模式闸门 ---------------------------- */
  /* ---------------------------- 版本页（玩法 + 版本） ---------------------------- */
  function rolesNow() { return ROLES; }
  function presetsNow() { return D.PRESETS; }
  function factionsNow() { return D.FACTIONS; }
  function svgNow(id, color, size) { return D.getRoleSvg(id, color, size); }

  /* 角色立绘统一入口：≤96px 的圆形图标用 art/role/s/<id>.webp；
     非角色符号（sun / moon）仍走矢量线稿；图缺失时整块回退 SVG。 */
  function roleIconHtml(id, color, svgSize, cls) {
    const svg = (root.AdvData && root.AdvData.ICONS && root.AdvData.ICONS[id])
      ? root.AdvData.getSvg(id, color, svgSize)
      : svgNow(id, color, svgSize);
    if (!ROLE_MAP[id]) return svg;
    return '<img class="' + (cls || 'em-img') + '" src="art/role/s/' + id + '.webp" alt="" decoding="async" ' +
      'onerror="this.onerror=null;this.parentNode.innerHTML=this.dataset.svg;" ' +
      'data-svg="' + String(svg).replace(/"/g, '&quot;') + '" />';
  }

  function artNow(id, cls) { return roleIconHtml(id, 'currentColor', 24, cls || 'em-img'); }
  function needCards(players) {
    const n = players === undefined ? App.players : players;
    return n + 3;
  }
  function validateNow(counts, players) { return E.validate(counts, players); }
  function hasNightAction(role) { return !!role.action; }

  function openModeGate() {
    App.flowToken++;
    App.narration.token++;
    clearInterval(App.narration.timer);
    V.cancel();
    closeHandoff();
    A.stopAmbience();
    A.duck(false);
    App.selMode = null;
    App.selVersion = null;
    syncGate();
    $('#mode-gate').classList.remove('hidden');
    document.body.classList.add('gate-open');
  }

  function syncGate() {
    $$('#vg-mode .vg-opt').forEach(function (b) {
      const on = b.dataset.mode === App.selMode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    const go = $('#vg-go');
    const ready = !!App.selMode;
    go.disabled = !ready;
    $('#vg-go-label').textContent = ready ? t('ver_go') : t('ver_go_hint');
  }

  function commitVersion() {
    if (!App.selMode) return false;
    App.mode = App.selMode;
    App.version = 'base';
    document.body.classList.remove('gate-open');
    document.body.dataset.mode = App.mode;
    document.body.dataset.version = 'base';
    $('#mode-gate').classList.add('hidden');
    Cards.setRoles(null);
    updateModeChrome();
    renderSetup();
    showScreen('setup');
    A.ensure();
    A.sting('tab');
    savePrefs();
    return true;
  }

  function updateModeChrome() {
    const chip = $('#mode-chip-text');
    if (chip) {
      chip.textContent = App.mode === 'narration' ? t('mode_narr_name')
        : (App.mode === 'full' ? t('mode_full_name') : '—');
    }
    document.body.dataset.mode = App.mode || '';
    const hint = $('#mode-hint');
    if (hint) hint.classList.toggle('hidden', App.mode !== 'narration');
    const sub = $('#setup-sub');
    if (sub) sub.textContent = App.mode === 'narration' ? t('setup_sub_narr') : t('setup_sub');
    const sd = $('#set-showdeck');
    if (sd) {
      const row = sd.closest('.switch-row');
      if (row) row.classList.toggle('hidden', App.mode !== 'full');
    }
    const waitEl = $('#set-wait');
    if (waitEl) {
      const row = waitEl.closest('.range-row');
      if (row) row.classList.toggle('hidden', App.mode === 'narration');
    }
    const paceRow = $('#row-pace');
    if (paceRow) paceRow.classList.toggle('hidden', App.mode !== 'narration');
    const cardsSub = $('#cards-sub');
    if (cardsSub) cardsSub.textContent = t('cards_sub');
  }

  function applyI18n() {
    document.documentElement.lang = App.lang === 'zh' ? 'zh-CN' : 'en';
    $$('[data-i18n]').forEach(function (el) {
      const k = el.dataset.i18n;
      const v = t(k);
      if (v !== k) el.textContent = v;
    });
    $('#btn-lang').textContent = t('lang_btn');
    $('#btn-sound').setAttribute('aria-pressed', A.muted ? 'false' : 'true');
    renderSetup();
    if (App.screen === 'cards') renderGallery();
    if (App.screen === 'rules') renderRules();
    if (App.screen === 'day') renderDay();
    if (App.screen === 'result' && App.lastResult) renderResult();
    if (App.screen === 'narrate') {
      const cur = App.narration.steps[App.narration.idx];
      if (cur) renderNarr(cur);
    }
    if (App.screen === 'narr-end') paintNarrSummary();
    updateModeChrome();
    savePrefs();
  }

  /* ---------------------------- 配板 ---------------------------- */
  function deckTotal() {
    return Object.keys(App.counts).reduce(function (a, k) { return a + (App.counts[k] || 0); }, 0);
  }

  function renderSetup() {
    $('#player-count').textContent = App.players;

    const chipsBox = $('#preset-chips');
    chipsBox.innerHTML = '';
    presetsNow().forEach(function (p) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (App.presetId === p.id ? ' active' : '');
      b.innerHTML = t(p.key) + '<small>' + (App.version === 'adv' ? p.players : p.players + 3) + '</small>';
      b.addEventListener('click', function () {
        applyPreset(p.id);
        A.sting('tab');
        renderSetup();
        savePrefs();
      });
      chipsBox.appendChild(b);
    });
    const custom = document.createElement('button');
    custom.type = 'button';
    custom.className = 'chip' + (App.presetId === 'custom' ? ' active' : '');
    custom.textContent = t('preset_custom');
    custom.addEventListener('click', function () {
      App.presetId = 'custom';
      renderSetup();
    });
    chipsBox.appendChild(custom);

    $('#preset-name').textContent = App.presetId === 'custom' ? t('preset_custom')
      : t((presetsNow().find(function (x) { return x.id === App.presetId; }) || presetsNow()[0]).key);

    const box = $('#role-groups');
    box.innerHTML = '';
    const order = App.version === 'adv' ? ['wolf', 'third', 'god', 'folk', 'any'] : ['wolf', 'bad', 'good', 'none'];
    order.forEach(function (f) {
      const list = rolesNow().filter(function (r) { return r.faction === f; });
      if (!list.length) return;
      const group = document.createElement('div');
      group.className = 'role-group';
      box.appendChild(group);
      const head = document.createElement('div');
      head.className = 'group-head';
      const subtotal = list.reduce(function (a, r) { return a + (App.counts[r.id] || 0); }, 0);
      head.innerHTML = '<b>' + factionsNow()[f][App.lang] + '</b><span>' + subtotal + ' ' + (App.lang === 'zh' ? '张' : 'cards') + '</span>';
      group.appendChild(head);

      list.forEach(function (role) {
        const qty = App.counts[role.id] || 0;
        const row = document.createElement('div');
        row.className = 'role-row';
        row.dataset.faction = role.faction;
        row.innerHTML =
          '<button type="button" class="role-emblem" data-role-id="' + role.id + '" aria-label="' + role.name[App.lang] + '">' + artNow(role.id, 're-img') + '</button>' +
          '<button type="button" class="role-main" data-role-id="' + role.id + '">' +
            '<span class="role-name"><b>' + role.name[App.lang] + '</b><span>' + role.name[App.lang === 'zh' ? 'en' : 'zh'] + '</span></span>' +
            '<span class="role-meta">' + t('max_tag', role.max) + ' · ' + briefOf(role) + '</span>' +
          '</button>' +
          '<div class="qty">' +
            '<button type="button" class="qty-dec" aria-label="minus"' + (qty <= 0 ? ' disabled' : '') + '>−</button>' +
            '<span class="' + (qty ? '' : 'zero') + '">' + qty + '</span>' +
            '<button type="button" class="qty-inc" aria-label="plus"' + (qty >= role.max ? ' disabled' : '') + '>+</button>' +
          '</div>';
        row.querySelector('.role-main').addEventListener('click', function () { openRoleSheet(role.id); });
        row.querySelector('.role-emblem').addEventListener('click', function () { openRoleSheet(role.id); });
        row.querySelector('.qty-dec').addEventListener('click', function () {
          App.counts[role.id] = Math.max(0, (App.counts[role.id] || 0) - 1);
          App.presetId = detectPreset() || 'custom';
          A.sting('tab'); renderSetup(); savePrefs();
        });
        row.querySelector('.qty-inc').addEventListener('click', function () {
          App.counts[role.id] = Math.min(role.max, (App.counts[role.id] || 0) + 1);
          App.presetId = detectPreset() || 'custom';
          A.sting('tab'); renderSetup(); savePrefs();
        });
        group.appendChild(row);
      });
    });

    const need = needCards();
    const total = deckTotal();
    const pill = $('#deck-pill');
    pill.classList.remove('ok', 'warn');
    if (total === need) { pill.textContent = t('deck_ok', total); pill.classList.add('ok'); }
    else if (total < need) { pill.textContent = t('deck_need', need - total); pill.classList.add('warn'); }
    else { pill.textContent = t('deck_over', total - need); pill.classList.add('warn'); }
    $('#deck-fill').style.width = Math.min(100, (total / need) * 100) + '%';

    const v = validateNow(App.counts, App.players);
    $('#btn-deal').disabled = !v.ok;
    $('#deal-label').textContent = v.ok
      ? (App.mode === 'narration' ? t('narr_begin') : t('btn_deal'))
      : t('btn_deal_locked');
    updateModeChrome();

    const noTeam = App.version === 'adv' ? 0
      : (App.counts.tanner || 0) + (App.counts.doppelganger || 0) + (App.counts.prince || 0) + (App.counts.cursed || 0);
    $('#special-warn').classList.toggle('hidden', noTeam === 0);
    let alphaNote = $('#alpha-note');
    if (!alphaNote) {
      alphaNote = document.createElement('p');
      alphaNote.id = 'alpha-note';
      alphaNote.className = 'warn-line';
      $('#special-warn').parentNode.insertBefore(alphaNote, $('#special-warn').nextSibling);
    }
    alphaNote.textContent = t('alpha_note');
    alphaNote.classList.toggle('hidden', !(App.counts.alphawolf > 0));

    syncSettingsUI();
  }

  /* 角色技能一句话（配板行内显示） */
  function briefOf(role) {
    const raw = (role.hint && role.hint[App.lang]) || '';
    return String(raw).replace(/^(无夜间行动|no night action)[。.，,\s]*/i, '');
  }

  /* 角色详情弹窗 */
  function openRoleSheet(id) {
    const role = ROLES.find(function (r) { return r.id === id; });
    if (!role) return;
    const lang = App.lang;
    $('#rs-emblem').innerHTML = artNow(role.id, 'rs-img');
    $('#rs-faction').textContent = t('role_faction_label') + ' · ' + factionsNow()[role.faction][lang];
    $('#rs-name').textContent = role.name[lang];
    $('#rs-en').textContent = role.name[lang === 'zh' ? 'en' : 'zh'];
    $('#rs-skill-label').textContent = t('role_skill');
    $('#rs-night-label').textContent = t('role_night');
    $('#rs-desc').textContent = role.desc[lang];
    $('#rs-hint').textContent = (role.hint && role.hint[lang]) || '—';
    $('#rs-max').textContent = t('role_max_label') + ' · ' + role.max + (lang === 'zh' ? ' 张' : ' cards');
    $('#role-sheet').classList.remove('hidden');
    document.body.classList.add('sheet-open');
    A.sting('tab');
  }

  function closeRoleSheet() {
    $('#role-sheet').classList.add('hidden');
    document.body.classList.remove('sheet-open');
  }

  /* 播报音色 */
  const VOICE_PACKS = D.VOICE_PACKS || [];
  const VOICE_DEFAULT = D.DEFAULT_VOICE || '05-yunyang';

  function normalizeVoice() {
    const has = VOICE_PACKS.some(function (v) { return v.id === App.settings.voicePack; });
    if (!has) App.settings.voicePack = VOICE_DEFAULT;
    return App.settings.voicePack;
  }

  function paintVoiceState(text, ok) {
    const el = $('#voice-state');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('ok', !!ok);
  }

  function renderVoiceChips() {
    const box = $('#voice-chips');
    if (!box || !VOICE_PACKS.length) return;
    box.innerHTML = '';
    const lang = App.lang;
    VOICE_PACKS.forEach(function (v) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'voice-chip' + (App.settings.voicePack === v.id ? ' on' : '');
      b.dataset.vid = v.id;
      const def = v.id === VOICE_DEFAULT ? '<span class="vdef">默认</span>' : '';
      b.innerHTML = '<span class="vn">' + v.name[lang] + def +
        '<span class="vd">' + v.note[lang] + '</span></span>';
      b.addEventListener('click', function () {
        if (App.settings.voicePack !== v.id) {
          App.settings.voicePack = v.id;
          A.sting('tab');
          savePrefs();
          renderVoiceChips();
          ensureVoice(true);
        }
        previewVoice(v.id);   /* 切换即出声；再点一次可复听 */
      });
      box.appendChild(b);
    });
  }

  /* 切音色时的试听句（必须存在于 voice/<id>.json 的 88 句里） */
  const VOICE_PREVIEW_TEXT = '预言家请睁眼。查看一名玩家的身份，或者查看两张中心牌。';

  function previewVoice(id) {
    previewUntil = Date.now() + 4000;
    /* 任何一环异常都不能静默：先试音色包，失败退系统语音，保证"点了必有声" */
    let hit = false;
    try {
      hit = V.previewLine(id, VOICE_PREVIEW_TEXT);      /* 清单已预取 → 同一帧出声 */
    } catch (e) { hit = false; }
    if (hit) { paintVoiceState(t('voice_pack_preview_ok', voiceNameOf(id)), true); return; }

    paintVoiceState(t('voice_pack_loading', 10));
    V.loadPack(id).then(function (ok) {
      if (!ok || App.settings.voicePack !== id) return false;
      try { return V.previewLine(id, VOICE_PREVIEW_TEXT); } catch (e) { return false; }
    }).then(function (ok2) {
      if (ok2) { paintVoiceState(t('voice_pack_preview_ok', voiceNameOf(id)), true); return; }
      if (App.settings.voicePack !== id) return;
      /* 兜底：系统语音念同一句，证明切换生效 */
      V.say(VOICE_PREVIEW_TEXT, { lang: App.lang });
      paintVoiceState(t('voice_pack_preview_ok', voiceNameOf(id)), true);
    });
  }

  function voiceNameOf(id) {
    const v = VOICE_PACKS.find(function (x) { return x.id === id; });
    return v ? v.name[App.lang] : id;
  }

  function bindVoiceReset() {
    const btn = $('#btn-voice-reset');
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (App.settings.voicePack === VOICE_DEFAULT) { previewVoice(VOICE_DEFAULT); return; }
      App.settings.voicePack = VOICE_DEFAULT;
      A.ensure(); A.sting('tab');
      savePrefs();
      renderVoiceChips();
      ensureVoice(true);
      previewVoice(VOICE_DEFAULT);
    });
  }

  let voiceLoading = null;
  let previewUntil = 0;   /* 试听提示的保护窗口 */

  /* 拉清单 + 预取整包；withProgress 时在设置里显示百分比 */
  function ensureVoice(withProgress) {
    const id = App.settings.voicePack;
    if (voiceLoading && voiceLoading.id === id) return voiceLoading.p;
    const p = V.prefetchPack(id, withProgress ? function (pct) {
      if (Date.now() < previewUntil) return;    /* 试听提示优先 */
      paintVoiceState(t('voice_pack_loading', pct));
    } : null).then(function (ok) {
      voiceLoading = null;
      if (App.settings.voicePack !== id) return ok;
      if (Date.now() < previewUntil) return ok;
      paintVoiceState(ok ? t('voice_pack_ready') : '', ok);
      return ok;
    });
    voiceLoading = { id: id, p: p };
    return p;
  }

  function renderSceneChips() {
    const box = $('#scene-chips');
    if (!box) return;
    box.innerHTML = '';
    (A.scenes || []).forEach(function (sc) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (App.settings.ambScene === sc.id ? ' active' : '');
      b.textContent = App.lang === 'zh' ? sc.zh : sc.en;
      b.addEventListener('click', function () {
        App.settings.ambScene = sc.id;
        A.ensure();
        A.setScene(sc.id);
        A.previewScene(sc.id);      /* 点场景即出声，9 秒后自动收 */
        A.sting('tab');
        renderSceneChips();
        savePrefs();
      });
      box.appendChild(b);
    });
  }

  /* 屏蔽白噪音：只留人声播报；播报页与夜晚页共用同一状态 */
  function bindMuteBtn(btn) {
    if (!btn) return;
    btn.addEventListener('click', function () {
      A.ensure();
      const next = !A.bedMuted;
      A.setBedMute(next);
      paintMuteAll();
      if (!next) A.sting('tab');
    });
  }

  function paintMuteAll() {
    const on = !!A.bedMuted;
    $$('#btn-mute, #btn-mute-night').forEach(function (b) {
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', on ? t('mute_off') : t('mute_on'));
    });
  }

  function syncSettingsUI() {
    renderVoiceChips();
    renderSceneChips();
    $('#set-voice').checked = App.settings.voice;
    $('#set-rate').value = App.settings.rate;
    $('#out-rate').textContent = Number(App.settings.rate).toFixed(2) + '×';
    $('#set-wait').value = App.settings.waitSec;
    $('#out-wait').textContent = App.settings.waitSec + 's';
    const paceEl = $('#set-pace');
    if (paceEl) {
      paceEl.value = App.settings.paceSec;
      $('#out-pace').textContent = App.settings.paceSec + 's';
    }
    $('#set-lone').checked = App.settings.loneWolf;
    $('#set-showdeck').checked = App.settings.showDeck;
    $('#set-amb').value = App.settings.amb;
    $('#out-amb').textContent = Math.round(App.settings.amb * 100) + '%';
    $('#vol-voice').value = App.settings.volVoice;
    $('#out-vol-voice').textContent = Math.round(App.settings.volVoice * 100) + '%';
    $('#vol-sfx').value = App.settings.volSfx;
    $('#out-vol-sfx').textContent = Math.round(App.settings.volSfx * 100) + '%';
    $('#vol-amb').value = App.settings.volAmb;
    $('#out-vol-amb').textContent = Math.round(App.settings.volAmb * 100) + '%';
    V.enabled = App.settings.voice;
    V.rate = App.settings.rate;
    A.setLevels({ amb: App.settings.amb, sfx: App.settings.volSfx, voice: App.settings.volVoice });
  }

  /* ---------------------------- 私密交接 ---------------------------- */
  let holdCtl = null;
  let currentHandoff = null;

  function bindHold(btn, fill, onDone) {
    let raf = null, start = 0, active = false;
    const DUR = 620;
    const setP = function (p) { fill.style.strokeDashoffset = String(339.3 * (1 - p)); };
    const tick = function () {
      if (!active) return;
      const p = Math.min(1, (performance.now() - start) / DUR);
      setP(p);
      if (p >= 1) {
        active = false;
        cancelAnimationFrame(raf);
        btn.disabled = true;
        onDone();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    const begin = function (e) {
      if (e && e.type === 'pointerdown') e.preventDefault();
      if (active || btn.disabled) return;
      active = true; start = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const end = function () {
      if (!active) return;
      active = false;
      cancelAnimationFrame(raf);
      setP(0);
    };
    btn.addEventListener('pointerdown', begin);
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('pointerleave', end);
    btn.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') begin(e); });
    btn.addEventListener('keyup', end);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return {
      reset: function () { setP(0); active = false; btn.disabled = false; }
    };
  }

  function openHandoff(opts) {
    return new Promise(function (resolve) {
      const box = $('#handoff');
      const content = $('#hof-content');
      const holdWrap = $('#hold-wrap');
      const doneBtn = $('#hof-done');
      const btn = $('#hold-btn');

      $('#hof-label').textContent = opts.label || t('handoff_to');
      $('#hof-player').textContent = opts.player;
      $('#hof-owner').textContent = opts.owner || '';
      $('#hof-note').textContent = opts.note || t('handoff_others');
      $('#hold-text').textContent = opts.holdText || t('handoff_hold');

      content.innerHTML = '';
      content.classList.add('hidden');
      holdWrap.classList.remove('hidden');
      doneBtn.classList.add('hidden');
      box.classList.remove('hidden');
      App.handoff.open = true;

      currentHandoff = opts;
      if (!holdCtl) {
        holdCtl = bindHold(btn, $('#hold-fill'), function () {
          const cur = currentHandoff || {};
          holdWrap.classList.add('hidden');
          content.classList.remove('hidden');
          A.sting('confirm');
          if (cur.render) cur.render(content, function () { closeHandoff(); }, cur);
          else doneBtn.classList.remove('hidden');
        });
      }
      holdCtl.reset();

      App.handoff.resolve = function () {
        box.classList.add('hidden');
        App.handoff.open = false;
        App.handoff.resolve = null;
        resolve();
      };
      doneBtn.onclick = function () { closeHandoff(); };
    });
  }

  function closeHandoff() {
    if (App.handoff.resolve) App.handoff.resolve();
  }

  function roleCardHtml(role, opts) {
    opts = opts || {};
    const lang = App.lang;
    const f = role.faction;
    const bg = f === 'wolf' ? '#a1242c' : (f === 'good' ? '#29587f' : (f === 'bad' ? '#5b3a6b' : '#a3701d'));
    const other = lang === 'zh' ? 'en' : 'zh';
    return '<div class="reveal-card">' +
      '<div class="rv-head">' +
        '<div class="rv-emblem">' + roleIconHtml(role.id, '#241708', 30) + '</div>' +
        '<div><h4>' + role.name[lang] + '</h4>' +
          '<div class="rv-en">' + role.name[other] + '</div>' +
          '<span class="rv-team" style="background:' + bg + '">' + D.FACTIONS[f][lang] + '</span>' +
        '</div>' +
      '</div>' +
      (opts.hideDesc ? '' : '<p>' + role.desc[lang] + '</p>') +
      (opts.hideHint ? '' : '<div class="rv-hint"><b>' + t('cards_hint_label') + '</b> · ' + role.hint[lang] + '</div>') +
      '</div>';
  }

  function finishBtn(text) {
    return '<button type="button" class="btn-primary wide" data-role="finish" style="margin-top:12px">' +
      (text || t('handoff_done')) + '</button>';
  }

  function bindFinish(el, done) {
    const b = el.querySelector('[data-role="finish"]');
    if (b) b.addEventListener('click', done);
  }

  /* ---------------------------- 播报版（实体牌） ---------------------------- */
  function startNarration() {
    if (App.mode !== 'narration') { openModeGate(); return; }
    const v = E.validate(App.counts, App.players);
    if (!v.ok) {
      toast(v.errors[0].code === 'no_wolf' ? t('toast_no_wolf') : t('toast_deck_bad'));
      return;
    }
    const N = App.narration;
    N.steps = E.buildNarrationSteps(App.counts, { loneWolf: App.settings.loneWolf });
    N.idx = 0;
    N.paused = false;
    N.token++;
    clearInterval(N.timer);
    V.cancel();
    A.ensure();
    A.startAmbience(App.settings.ambScene);
    V.enabled = App.settings.voice;
    V.rate = App.settings.rate;
    showScreen('narrate');
    narrRun(N.token);
  }

  async function narrRun(tk) {
    const N = App.narration;
    while (N.idx < N.steps.length && tk === N.token) {
      const step = N.steps[N.idx];
      renderNarr(step);
      let narrCueMs = 0;
      if (step.sting) {
        const nm = step.type === 'dawn' ? 'dawn' : step.roleId;
        const landedCue = step.type === 'role' && !!LANDED_SFX[step.roleId];
        const ms = A.sting(nm, landedCue ? ROLE_CUE_MUL : 1) || 0;
        if (landedCue && ms) narrCueMs = ms;
      }
      await wait(narrCueMs ? narrCueMs + 200 : (step.type === 'intro' ? 240 : 620));
      if (tk !== N.token) return;

      if (step.open && step.open[App.lang]) {
        await V.say(step.open[App.lang], { lang: App.lang, pitch: 0.9, rate: App.settings.rate });
      }
      if (tk !== N.token) return;

      /* 播报模式同样落角色台词：成片优先，缺片回落旁白音色念台词；
         已落地角色（narrCueMs>0）的新版成片已在开场播出，不再重复 */
      if (step.type === 'role' && step.roleId && step.flavor && !narrCueMs) {
        let qr = V.sayQuote ? V.sayQuote(step.roleId, App.lang, { volume: 0.92 }) : null;
        if (qr) qr = await qr;
        if (tk !== N.token) return;
        if (qr === null || qr === 'missing') {
          await V.say(step.flavor[App.lang], { lang: App.lang, pitch: 0.9, rate: App.settings.rate });
          if (tk !== N.token) return;
        }
      }

      if (step.type !== 'dawn') {
        /* 每幕统一 5 秒：台词念完即开始倒数，倒数结束自动进下一幕 */
        const holdSec = step.type === 'intro' ? 5 : Math.max(3, App.settings.paceSec || 5);
        const ok = await narrHold(tk, holdSec);
        if (!ok || tk !== N.token) return;
      }

      if (step.close && step.close[App.lang]) {
        await V.say(step.close[App.lang], { lang: App.lang, pitch: 0.9, rate: App.settings.rate });
      }
      if (tk !== N.token) return;
      await wait(step.type === 'dawn' ? 300 : 480);
      if (step.type === 'dawn') {
        /* 整夜不行动的村民：台词落在播报的最后几秒（天亮了之后、结束之前） */
        if ((App.counts.villager || 0) > 0) {
          let qv = V.sayQuote ? V.sayQuote('villager', App.lang, { volume: 0.92 }) : null;
          if (qv) await qv;
          if (tk !== N.token) return;
        }
        narrFinish(); return;
      }
      N.idx++;
    }
    if (tk === N.token) narrFinish();
  }

  function narrHold(tk, sec) {
    return new Promise(function (resolve) {
      const N = App.narration;
      let left = Math.max(1, sec);
      const total = left;
      paintNarrHold(left, total);
      clearInterval(N.timer);
      const iv = setInterval(function () {
        if (tk !== N.token) { clearInterval(iv); resolve(false); return; }
        if (N.paused) return;
        left--;
        paintNarrHold(left, total);
        if (left <= 0) { clearInterval(iv); resolve(true); }
      }, 1000);
      N.timer = iv;
    });
  }

  function paintNarrHold(left, total) {
    App.narration.left = left;
    const c = $('#narr-count');
    if (c) c.textContent = left > 0 ? t('narr_countdown', left) : '';
    const f = $('#narr-count-fill');
    if (f) f.style.width = Math.max(0, Math.min(100, (1 - left / total) * 100)) + '%';
  }

  function renderNarr(step) {
    const N = App.narration;
    const total = N.steps.length || 1;
    $('#narr-prog').style.width = (((N.idx + 1) / total) * 100) + '%';
    $('#narr-step').textContent = (N.idx + 1) + ' / ' + total;

    let icon = 'moon', title = t('night_intro_title'), kicker = 'NIGHT FALLS';
    if (step.type === 'role') {
      const r = ROLE_MAP[step.roleId];
      icon = r.id;
      title = r.name[App.lang];
      kicker = D.FACTIONS[r.faction][App.lang];
    } else if (step.type === 'dawn') {
      icon = 'sun'; title = t('day_title'); kicker = 'DAWN';
    }
    $('#narr-emblem').innerHTML = roleIconHtml(icon, '#e8cf9b', 48);
    $('#narr-kicker').textContent = kicker;
    $('#narr-title').textContent = title;
    $('#narr-text').textContent = (step.open && step.open[App.lang]) || '';
    $('#narr-dots').innerHTML = N.steps.map(function (s2, i) {
      return '<i class="' + (i < N.idx ? 'done' : (i === N.idx ? 'now' : '')) + '"></i>';
    }).join('');
    $('#narr-count').textContent = '';
    $('#narr-count-fill').style.width = '0%';
    $('#btn-narr-pause').textContent = N.paused ? t('narr_resume') : t('narr_pause');
  }

  function narrPause() {
    const N = App.narration;
    N.paused = !N.paused;
    $('#btn-narr-pause').textContent = N.paused ? t('narr_resume') : t('narr_pause');
    if (N.paused) {
      V.cancel();
      A.duck(false);
      A.pauseBed();
      return;
    }
    A.resumeBed();
    // 从当前这一幕重新起播，保证暂停/继续的语义稳定
    N.token++;
    clearInterval(N.timer);
    narrRun(N.token);
  }

  function narrJump(delta) {
    const N = App.narration;
    if (!N.steps.length) return;
    N.token++;
    clearInterval(N.timer);
    V.cancel();
    N.paused = false;
    $('#btn-narr-pause').textContent = t('narr_pause');
    const next = N.idx + delta;
    if (next >= N.steps.length) { narrFinish(); return; }
    N.idx = Math.max(0, next);
    narrRun(N.token);
  }

  function narrStop() {
    narrFinish();
  }

  function narrFinish() {
    const N = App.narration;
    N.token++;
    clearInterval(N.timer);
    V.cancel();
    A.stopAmbience();
    showScreen('narr-end');
    $('#narr-end-emblem').innerHTML = D.getRoleSvg('sun', '#e8cf9b', 40);
    paintNarrSummary();
    A.sting('dawn');
  }

  function paintNarrSummary() {
    const total = deckTotal();
    const names = ROLES.filter(function (r) { return (App.counts[r.id] || 0) > 0; })
      .map(function (r) { return r.name[App.lang] + '×' + App.counts[r.id]; }).join(' · ');
    const el = $('#narr-summary');
    if (el) el.textContent = t('narr_summary', App.players, total) + ' · ' + names;
  }

  /* ---------------------------- 开局 ---------------------------- */
  function resetNight() {
    App.night.steps = [];
    App.night.idx = 0;
    App.night.paused = false;
    App.night.inAction = false;
  }

  async function startGame() {
    if (App.mode === 'narration') { startNarration(); return; }
    if (!App.mode) { openModeGate(); return; }
    const v = E.validate(App.counts, App.players);
    if (!v.ok) {
      toast(v.errors[0].code === 'no_wolf' ? t('toast_no_wolf') : t('toast_deck_bad'));
      return;
    }
    A.ensure();
    A.startAmbience(App.settings.ambScene);
    V.enabled = App.settings.voice;
    V.rate = App.settings.rate;

    try {
      App.game = E.createGame({
        players: App.players, counts: App.counts,
        loneWolf: App.settings.loneWolf, waitSec: App.settings.waitSec, showDeck: App.settings.showDeck
      });
    } catch (e) {
      toast(String(e.message || e));
      return;
    }
    App.votes = { idx: 0, cast: {} };
    App.lastResult = null;
    resetNight();
    App.night.steps = E.buildSteps(App.game);
    showScreen('night');
    renderNightStepTitle(App.night.steps[0]);
    A.sting('nightfall');

    const token = ++App.flowToken;
    await wait(650);
    if (token !== App.flowToken) return;

    if (App.settings.showDeck) {
      const ok = await previewHands(token);
      if (!ok || token !== App.flowToken) return;
    }
    await runNight(token);
  }

  async function previewHands(token) {
    for (let i = 0; i < App.game.players; i++) {
      if (token !== App.flowToken) return false;
      await openHandoff({
        label: t('handoff_to'),
        player: String(i + 1),
        owner: t('handoff_sub_card'),
        note: t('handoff_others'),
        holdText: t('handoff_hold_short'),
        render: function (el, done) {
          el.innerHTML = roleCardHtml(ROLE_MAP[App.game.hand[i]]);
          const b = document.createElement('button');
          b.className = 'btn-primary wide';
          b.type = 'button';
          b.textContent = t('handoff_done');
          b.addEventListener('click', done);
          el.appendChild(b);
        }
      });
      if (token !== App.flowToken) return false;
      await wait(150);
    }
    return true;
  }

  /* ---------------------------- 夜晚渲染 ---------------------------- */
  function renderNightStepTitle(step) {
    const total = App.night.steps.length || 1;
    const idx = Math.min(App.night.idx, total - 1);
    $('#night-prog').style.width = (((idx + 1) / total) * 100) + '%';
    $('#night-step').textContent = (idx + 1) + ' / ' + total;

    let icon = 'moon', title = t('night_intro_title'), kicker = 'NIGHT FALLS';
    if (step.type === 'role') {
      const role = ROLE_MAP[step.roleId];
      icon = role.id;
      title = role.name[App.lang];
      kicker = D.FACTIONS[role.faction][App.lang];
    } else if (step.type === 'dawn') {
      icon = 'sun'; title = t('day_title'); kicker = 'DAWN';
    }

    const dots = $('#night-dots');
    if (dots) {
      dots.innerHTML = App.night.steps.map(function (s2, i2) {
        return '<i class="' + (i2 < idx ? 'done' : (i2 === idx ? 'now' : '')) + '"></i>';
      }).join('');
    }
    $('#night-emblem').innerHTML = roleIconHtml(icon, '#e8cf9b', 52);
    $('#night-kicker').textContent = kicker;
    $('#night-title').textContent = title;
    $('#night-text').textContent = (step.open && step.open[App.lang]) || '';
    $('#night-action').innerHTML = '';
  }

  async function runNight(token) {
    while (App.night.idx < App.night.steps.length) {
      if (token !== App.flowToken) return;
      const step = App.night.steps[App.night.idx];
      renderNightStepTitle(step);

      if (step.type === 'intro') {
        await V.say(step.open[App.lang], { lang: App.lang, pitch: 0.88, rate: App.settings.rate });
        await wait(450);
      } else if (step.type === 'dawn') {
        A.sting('dawn');
        await wait(850);
        await V.say(step.open[App.lang], { lang: App.lang, pitch: 1.02, rate: App.settings.rate });
        if (token !== App.flowToken) return;
        /* 整夜不行动的村民：天亮念完、进入白天前播 */
        if ((App.counts.villager || 0) > 0) {
          const qv = V.sayQuote ? V.sayQuote('villager', App.lang, { volume: 0.92 }) : null;
          if (qv) await qv;
          if (token !== App.flowToken) return;
        }
        goDay();
        return;
      } else {
        await playRoleStep(step, token);
      }
      if (token !== App.flowToken) return;
      if (App.night.paused) return;
      App.night.idx++;
      await wait(380);
    }
    if (token === App.flowToken) goDay();
  }

  async function playRoleStep(step, token) {
    const roleId = step.roleId;
    const role = ROLE_MAP[roleId];
    const actors = E.actorsFor(App.game, roleId);

    let cueMs = 0;
    if (step.sting) {
      const landedCue = !!LANDED_SFX[roleId];
      const ms = A.sting(roleId, landedCue ? ROLE_CUE_MUL : 1) || 0;
      if (landedCue && ms) cueMs = ms;
    }
    await wait(cueMs ? cueMs + 200 : (roleId === 'werewolf' ? 800 : 300));
    if (token !== App.flowToken) return;

    await V.say(step.open[App.lang], { lang: App.lang, pitch: 0.9, rate: App.settings.rate });
    if (token !== App.flowToken) return;

    if (roleId === 'dreamwolf') {
      $('#night-action').innerHTML = '<p class="waiting-note">' + t('night_dream_thumb') + '</p>';
      await wait(1200);
    } else if (!actors.length) {
      $('#night-action').innerHTML = '<p class="waiting-note">' + t('night_no_actor') + '</p>';
      await wait(600);
    } else {
      if (step.flavor && !cueMs) {
        /* 角色台词：优先播成片 quotes/<lang>/<roleId>.mp3（拟声词音效 + 角色自己的配音）；
           成片缺失（如捣蛋鬼本轮跳过）或加载失败时，回落旁白音色包按旧方式念台词 */
        let qr = V.sayQuote ? V.sayQuote(roleId, App.lang, { volume: 0.92 }) : null;
        if (qr) qr = await qr;
        if (token !== App.flowToken) return;
        if (qr === null || qr === 'missing') {
          await V.say(step.flavor[App.lang], {
            lang: App.lang, pitch: role.voice.pitch, rate: role.voice.rate, volume: 0.92
          });
          if (token !== App.flowToken) return;
        }
      }
      App.night.inAction = true;
      if (role.group) {
        const label = actors.map(function (i) { return i + 1; }).join(' · ');
        await openHandoff({
          label: t('handoff_to'),
          player: label,
          owner: t('handoff_sub_group'),
          note: t('handoff_others'),
          holdText: t('handoff_hold_short'),
          render: function (el, done) { renderGroupAction(el, roleId, actors, done); }
        });
      } else {
        for (let k = 0; k < actors.length; k++) {
          if (token !== App.flowToken) return;
          const actor = actors[k];
          await openHandoff({
            label: t('handoff_to'),
            player: String(actor + 1),
            owner: t('handoff_sub_act'),
            note: t('handoff_others'),
            holdText: t('handoff_hold_short'),
            render: function (el, done) { renderAction(el, roleId, actor, done); }
          });
        }
      }
      App.night.inAction = false;
      // 行动缓冲按真实秒数等待（原先 180ms/秒的换算让设置名不副实），封顶 10 秒
      await wait(Math.min(10000, Math.max(1000, (App.settings.waitSec || 7) * 1000)));
    }

    if (token !== App.flowToken) return;
    if (step.close && step.close[App.lang]) {
      await V.say(step.close[App.lang], { lang: App.lang, pitch: 0.9, rate: App.settings.rate });
    }
  }

  /* ---------------------------- 行动面板基础件 ---------------------------- */
  function playerGrid(count, exclude, lang) {
    let html = '<div class="act-grid" data-role="grid">';
    for (let i = 0; i < count; i++) {
      const dis = exclude.indexOf(i) > -1;
      html += '<button type="button" class="p-btn' + (dis ? ' self' : '') + '" data-p="' + i + '"' + (dis ? ' disabled' : '') + '>' +
        (i + 1) + '<small>' + (dis ? (lang === 'zh' ? '不可选' : 'n/a') : (lang === 'zh' ? '座位' : 'seat')) + '</small></button>';
    }
    return html + '</div>';
  }

  function centerGrid(lang, disabledIdx) {
    let html = '<div class="center-cards" data-role="center">';
    for (let i = 0; i < 3; i++) {
      const dis = disabledIdx && disabledIdx.indexOf(i) > -1;
      html += '<button type="button" class="c-btn" data-c="' + i + '"' + (dis ? ' disabled' : '') + '><span class="c-mark">?</span><small>' + (lang === 'zh' ? '中央 ' + (i + 1) : 'Center ' + (i + 1)) + '</small></button>';
    }
    return html + '</div>';
  }

  function shieldedList() {
    const list = [];
    if (App.game.shield > -1) list.push(App.game.shield);
    return list;
  }

  function teamChips(list, lang) {
    if (!list.length) return '<p class="act-note">' + t('night_alone') + '</p>';
    return '<div class="team-list">' + list.map(function (i) {
      return '<span class="team-chip">' + (i + 1) + (lang === 'zh' ? ' 号' : '') + '</span>';
    }).join('') + '</div>';
  }

  /* ---------------------------- 群体行动 ---------------------------- */
  function renderGroupAction(el, roleId, actors, done) {
    const lang = App.lang;
    const game = App.game;

    if (roleId === 'werewolf') {
      const pack = E.wolfCardPlayers(game);
      const wolfCount = pack.length;
      const lone = App.settings.loneWolf && wolfCount === 1;
      let html = '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.werewolf.name[lang] + ' · ' + D.FACTIONS.wolf[lang] + '</div>' +
        '<p class="act-note">' + (lang === 'zh' ? '互相确认同伴。天亮后你们要互相掩护。' : 'Confirm your pack. Cover for each other at dawn.') + '</p>' +
        teamChips(pack, lang);
      if (game.hand.concat(game.center).indexOf('dreamwolf') > -1) {
        html += '<p class="act-note">' + t('night_dream_thumb') + '</p>';
      }
      if (lone) {
        const cn = game.center.length;
        const cnZh = cn === 4 ? '四' : '三';
        html += '<p class="act-note">' + (lang === 'zh'
          ? '只有你一个狼人：从中间这' + cnZh + '张牌里选一张看。'
          : 'You are the only Wolf: pick one of the ' + cn + ' center cards.') + '</p>' + centerGrid(lang);
      }
      html += finishBtn() + '</div>';
      el.innerHTML = html;
      $$('.c-btn', el).forEach(function (b) {
        b.addEventListener('click', function () {
          const c = Number(b.dataset.c);
          const roleId2 = E.peekCenter(game, actors[0], c);
          $$('.c-btn', el).forEach(function (x) { x.disabled = true; });
          b.classList.add('on');
          const box = document.createElement('div');
          box.innerHTML = roleCardHtml(ROLE_MAP[roleId2], { hideHint: true });
          el.querySelector('.act-card').appendChild(box);
          A.sting('seer');
        });
      });
      bindFinish(el, done);
      return;
    }

    if (roleId === 'minion') {
      const pack = E.wolfCardPlayers(game);
      el.innerHTML = '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.minion.name[lang] + '</div>' +
        '<p class="act-note">' + (pack.length
          ? (lang === 'zh' ? '这些座位是狼人。狼人不知道你是谁，天亮后你要把这局搅乱。' : 'These seats are the Wolves. They do not know you - confuse the village at dawn.')
          : t('night_no_wolf')) + '</p>' +
        (pack.length ? teamChips(pack, lang) : '') +
        finishBtn() + '</div>';
      bindFinish(el, done);
      return;
    }

    if (roleId === 'mason') {
      const mates = E.actorsFor(game, 'mason').filter(function (i) { return actors.indexOf(i) === -1; });
      el.innerHTML = '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.mason.name[lang] + '</div>' +
        '<p class="act-note">' + (mates.length
          ? (lang === 'zh' ? '这是另一位守夜人，天亮后你们可以互证。' : 'This is the other Mason. You can vouch for each other.')
          : (lang === 'zh' ? '你独自醒来，另一张守夜人在中央。' : 'You woke alone - the other Mason is in the center.')) + '</p>' +
        teamChips(mates, lang) +
        finishBtn() + '</div>';
      bindFinish(el, done);
      return;
    }

    el.innerHTML = '<div class="act-card"><p class="act-note">' + t('night_action_ready') + '</p>' + finishBtn() + '</div>';
    bindFinish(el, done);
  }

  /* ---------------------------- 单人行动 ---------------------------- */
  function renderAction(el, roleId, actor, done, banner) {
    const lang = App.lang;
    const game = App.game;
    const shield = shieldedList();
    const noSelf = [actor].concat(shield);
    const head = banner ? '<p class="waiting-note" style="margin:0 0 8px">' + banner + '</p>' : '';

    /* 哨兵 */
    if (roleId === 'sentinel') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.sentinel.name[lang] + '</div>' +
        '<p class="act-note">' + (lang === 'zh' ? '选一名其他玩家放上盾牌：这张牌整夜不可被交换、也不可被查看。' : 'Shield one other player: that card cannot be swapped or peeked all night.') + '</p>' +
        playerGrid(game.players, noSelf, lang) +
        '<button type="button" class="btn-gold wide" data-role="confirm" style="margin-top:12px" disabled>' + t('night_confirm') + '</button>' +
        '</div><div data-role="result"></div>';
      wirePick(el, done, function (sel) {
        E.setShield(game, actor, sel);
        el.querySelector('[data-role="result"]').innerHTML =
          '<div class="reveal-card"><p style="margin:0">' + t('night_shield_done', sel + 1) + '</p></div>' + finishBtn();
        bindFinish(el.querySelector('[data-role="result"]'), done);
        el.querySelector('[data-role="confirm"]').disabled = true;
        A.sting('sentinel', ROLE_CUE_MUL);
      });
      return;
    }

    /* 变形幽灵 */
    if (roleId === 'doppelganger') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.doppelganger.name[lang] + '</div>' +
        '<p class="act-note">' + (lang === 'zh' ? '看一名其他玩家的身份，并变成他。' : 'Look at one other player and become that role.') + '</p>' +
        playerGrid(game.players, noSelf, lang) +
        '<button type="button" class="btn-gold wide" data-role="confirm" style="margin-top:12px" disabled>' + t('night_confirm') + '</button>' +
        '</div><div data-role="result"></div>';
      wirePick(el, done, function (sel) {
        const copied = E.setDoppel(game, actor, sel);
        const result = el.querySelector('[data-role="result"]');
        const join = ['werewolf', 'minion', 'mason'].indexOf(copied) > -1;
        const hasAction = !!(ROLE_MAP[copied] && ROLE_MAP[copied].action);
        result.innerHTML = '<p class="waiting-note">' + t('night_copied', ROLE_MAP[copied].name[lang]) + '</p>' +
          roleCardHtml(ROLE_MAP[copied], { hideHint: true }) +
          (join ? '<p class="waiting-note">' + t('night_copied_note') + '</p>' : '');
        A.sting('doppelganger');
        const oldCard = el.querySelector('.act-card');
        if (oldCard) oldCard.remove();   // 复制完成后收起原面板，避免两套按钮并存
        if (copied === 'werewolf' || join || !hasAction || copied === 'doppelganger') {
          result.innerHTML += finishBtn();
          bindFinish(result, done);
          return;
        }
        // 立即执行新角色技能
        const box = document.createElement('div');
        result.appendChild(box);
        renderAction(box, copied, actor, done, (lang === 'zh' ? '变成' + ROLE_MAP[copied].name.zh + '后，立刻执行：' : 'As ' + ROLE_MAP[copied].name.en + ', act now:'));
      });
      return;
    }

    /* 狼人首领 */
    if (roleId === 'alphawolf') {
      if (!game.extraWolf) {
        el.innerHTML = head + '<div class="act-card"><p class="act-note">' + t('night_no_actor') + '</p>' + finishBtn() + '</div>';
        bindFinish(el, done);
        return;
      }
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.alphawolf.name[lang] + '</div>' +
        '<p class="act-note">' + (lang === 'zh' ? '把额外的那张狼人牌换给一名玩家（可以是你自己）。' : 'Give the extra Wolf card to any player (yourself included).') + '</p>' +
        playerGrid(game.players, shield, lang) +
        '<button type="button" class="btn-gold wide" data-role="confirm" style="margin-top:12px" disabled>' + t('night_confirm') + '</button>' +
        '</div><div data-role="result"></div>';
      wirePick(el, done, function (sel) {
        E.swapExtraWolf(game, sel);
        el.querySelector('[data-role="result"]').innerHTML =
          '<div class="reveal-card"><p style="margin:0">' +
          (lang === 'zh' ? (sel + 1) + ' 号拿到了额外的狼人牌，你拿到了他原来的牌（不看）。' : 'Player ' + (sel + 1) + ' now holds the extra Wolf card; you took their old card, unseen.') +
          '</p></div>' + finishBtn();
        bindFinish(el.querySelector('[data-role="result"]'), done);
        el.querySelector('[data-role="confirm"]').disabled = true;
        A.sting('alphawolf', ROLE_CUE_MUL);
      });
      return;
    }

    /* 神秘狼人 */
    if (roleId === 'mysticwolf') {
      el.innerHTML = head + simplePeekHtml('mysticwolf', noSelf, lang);
      wirePeek(el, done, function (sel) {
        const r = E.viewPlayer(game, actor, sel);
        revealResult(el, r, done, 'mysticwolf');
      });
      return;
    }

    /* 预言家 */
    if (roleId === 'seer') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.seer.name[lang] + '</div>' +
        '<div class="seg" data-role="mode" style="margin-top:10px">' +
          '<button type="button" class="seg-btn active" data-m="player">' + t('night_seer_mode_player') + '</button>' +
          '<button type="button" class="seg-btn" data-m="center">' + t('night_seer_mode_center') + '</button>' +
        '</div>' +
        '<div data-role="body"></div>' +
        '<button type="button" class="btn-gold wide" data-role="confirm" style="margin-top:12px" disabled>' + t('night_confirm') + '</button>' +
        '</div><div data-role="result"></div>';
      let mode = 'player', selP = -1, selC = [];
      const body = el.querySelector('[data-role="body"]');
      const confirm = el.querySelector('[data-role="confirm"]');
      const result = el.querySelector('[data-role="result"]');

      const paint = function () {
        result.innerHTML = '';
        if (mode === 'player') {
          body.innerHTML = '<p class="act-note">' + t('night_pick_player') + '</p>' + playerGrid(game.players, noSelf, lang);
          selP = -1;
          $$('.p-btn', body).forEach(function (b) {
            b.addEventListener('click', function () {
              selP = Number(b.dataset.p);
              $$('.p-btn', body).forEach(function (x) { x.classList.remove('on'); });
              b.classList.add('on');
              confirm.disabled = false;
            });
          });
          confirm.disabled = true;
        } else {
          body.innerHTML = '<p class="act-note">' + t('night_center_pick') + '</p>' + centerGrid(lang);
          selC = [];
          $$('.c-btn', body).forEach(function (b) {
            b.addEventListener('click', function () {
              b.classList.toggle('on');
              selC = $$('.c-btn.on', body).map(function (x) { return Number(x.dataset.c); });
              confirm.disabled = selC.length !== 2;
            });
          });
          confirm.disabled = true;
        }
      };
      paint();
      $$('[data-role="mode"] .seg-btn', el).forEach(function (b) {
        b.addEventListener('click', function () {
          mode = b.dataset.m;
          $$('[data-role="mode"] .seg-btn', el).forEach(function (x) { x.classList.toggle('active', x === b); });
          paint();
        });
      });
      confirm.addEventListener('click', function () {
        let ids = [];
        if (mode === 'player') ids = [E.viewPlayer(game, actor, selP)];
        else ids = selC.map(function (c) { return E.peekCenter(game, actor, c); });
        result.innerHTML = ids.map(function (id) { return roleCardHtml(ROLE_MAP[id], { hideHint: true }); }).join('') + finishBtn();
        bindFinish(result, done);
        confirm.disabled = true;
        $$('.p-btn, .c-btn', body).forEach(function (x) { x.disabled = true; });
        A.sting('seer');
      });
      return;
    }

    /* 见习预言家 */
    if (roleId === 'apprentice') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.apprentice.name[lang] + '</div>' +
        '<p class="act-note">' + t('night_center_pick') + '</p>' + centerGrid(lang) +
        '</div><div data-role="result"></div>';
      $$('.c-btn', el).forEach(function (b) {
        b.addEventListener('click', function () {
          const c = Number(b.dataset.c);
          const id = E.peekCenter(game, actor, c);
          const result = el.querySelector('[data-role="result"]');
          result.innerHTML = roleCardHtml(ROLE_MAP[id], { hideHint: true }) + finishBtn();
          bindFinish(result, done);
          $$('.c-btn', el).forEach(function (x) { x.disabled = true; });
          A.sting('seer');
        });
      });
      return;
    }

    /* 研究员：依次看两名，看到狼立刻变狼 */
    if (roleId === 'pi') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.pi.name[lang] + '</div>' +
        '<p class="act-note" data-role="hint">' + t('night_pi_step1') + '</p>' +
        '<div data-role="body">' + playerGrid(game.players, noSelf, lang) + '</div>' +
        '</div><div data-role="result"></div>';
      const body = el.querySelector('[data-role="body"]');
      const hint = el.querySelector('[data-role="hint"]');
      const result = el.querySelector('[data-role="result"]');
      let peeks = 0;

      const bindGrid = function (exclude) {
        body.innerHTML = playerGrid(game.players, exclude, lang);
        $$('.p-btn', body).forEach(function (b) {
          b.addEventListener('click', function () {
            const sel = Number(b.dataset.p);
            const id = E.viewPlayer(game, actor, sel);
            peeks++;
            const isWolf = id && D.WOLF_ROLES.indexOf(id) > -1;
            result.innerHTML += roleCardHtml(ROLE_MAP[id], { hideHint: true });
            A.sting('seer');
            if (isWolf) {
              E.markPiwolf(game, actor);
              result.innerHTML += '<p class="waiting-note">' + t('night_pi_turned') + '</p>' + finishBtn();
              bindFinish(result, done);
              body.innerHTML = '';
              return;
            }
            if (peeks >= 2) {
              result.innerHTML += finishBtn();
              bindFinish(result, done);
              body.innerHTML = '';
              return;
            }
            hint.textContent = t('night_pi_step2');
            bindGrid([actor, sel].concat(shieldedList()));
            const skip = document.createElement('button');
            skip.type = 'button';
            skip.className = 'btn-ghost wide';
            skip.style.marginTop = '10px';
            skip.textContent = t('night_skip_action');
            skip.addEventListener('click', function () {
              result.innerHTML += finishBtn();
              bindFinish(result, done);
              body.innerHTML = '';
            });
            body.appendChild(skip);
          });
        });
      };
      bindGrid(noSelf);
      return;
    }

    /* 强盗 */
    if (roleId === 'robber') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.robber.name[lang] + '</div>' +
        '<p class="act-note">' + t('night_pick_player') + '</p>' +
        playerGrid(game.players, noSelf, lang) +
        '<button type="button" class="btn-gold wide" data-role="confirm" style="margin-top:12px" disabled>' + t('night_confirm') + '</button>' +
        '</div><div data-role="result"></div>';
      wirePick(el, done, function (sel) {
        E.swapPlayers(game, actor, sel);
        const mine = game.hand[actor];
        el.querySelector('[data-role="result"]').innerHTML =
          '<p class="waiting-note">' + t('night_new_card') + '</p>' + roleCardHtml(ROLE_MAP[mine]) + finishBtn();
        bindFinish(el.querySelector('[data-role="result"]'), done);
        el.querySelector('[data-role="confirm"]').disabled = true;
        A.sting('robber', ROLE_CUE_MUL);
      });
      return;
    }

    /* 女巫：看一张中心牌，再换给一名其他玩家 */
    if (roleId === 'witch') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.witch.name[lang] + '</div>' +
        '<p class="act-note" data-role="hint">' + t('night_center_pick') + '</p>' +
        '<div data-role="body">' + centerGrid(lang) + '</div>' +
        '</div><div data-role="result"></div>';
      const body = el.querySelector('[data-role="body"]');
      const hint = el.querySelector('[data-role="hint"]');
      const result = el.querySelector('[data-role="result"]');
      let picked = -1;
      $$('.c-btn', body).forEach(function (b) {
        b.addEventListener('click', function () {
          if (picked > -1) return;
          picked = Number(b.dataset.c);
          const id = E.peekCenter(game, actor, picked);
          result.innerHTML = roleCardHtml(ROLE_MAP[id], { hideHint: true }) +
            '<p class="waiting-note">' + t('night_witch_swap') + '</p>';
          hint.textContent = t('night_witch_swap');
          body.innerHTML = playerGrid(game.players, noSelf, lang);
          A.sting('witch', ROLE_CUE_MUL);
          $$('.p-btn', body).forEach(function (p) {
            p.addEventListener('click', function () {
              const sel = Number(p.dataset.p);
              E.swapWithCenter(game, sel, picked);
              result.innerHTML += '<p class="waiting-note">' + t('night_swapped') + ' · ' + t('night_swapped_note') + '</p>' + finishBtn();
              bindFinish(result, done);
              body.innerHTML = '';
            });
          });
        });
      });
      return;
    }

    /* 傻瓜：整体左移 / 右移 */
    if (roleId === 'idiot') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.idiot.name[lang] + '</div>' +
        '<p class="act-note">' + t('night_idiot_dir') + '</p>' +
        '<div style="display:flex;gap:10px;margin-top:12px">' +
          '<button type="button" class="btn-ghost" style="flex:1" data-dir="-1">' + t('night_left') + '</button>' +
          '<button type="button" class="btn-ghost" style="flex:1" data-dir="1">' + t('night_right') + '</button>' +
        '</div></div><div data-role="result"></div>';
      $$('[data-dir]', el).forEach(function (b) {
        b.addEventListener('click', function () {
          E.rotateOthers(game, actor, Number(b.dataset.dir));
          el.querySelector('[data-role="result"]').innerHTML =
            '<div class="reveal-card"><p style="margin:0">' + t('night_swapped') + ' · ' + t('night_swapped_note') + '</p></div>' + finishBtn();
          bindFinish(el.querySelector('[data-role="result"]'), done);
          $$('[data-dir]', el).forEach(function (x) { x.disabled = true; });
          A.sting('idiot', ROLE_CUE_MUL);
        });
      });
      return;
    }

    /* 捣蛋鬼 */
    if (roleId === 'troublemaker') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.troublemaker.name[lang] + '</div>' +
        '<p class="act-note">' + t('night_pick_two') + '</p>' +
        playerGrid(game.players, noSelf, lang) +
        '<button type="button" class="btn-gold wide" data-role="confirm" style="margin-top:12px" disabled>' + t('night_confirm') + '</button>' +
        '</div><div data-role="result"></div>';
      const body = el.querySelector('[data-role="grid"]');
      const confirm = el.querySelector('[data-role="confirm"]');
      const result = el.querySelector('[data-role="result"]');
      const picked = [];
      $$('.p-btn', body).forEach(function (b) {
        b.addEventListener('click', function () {
          const idx = Number(b.dataset.p);
          const at = picked.indexOf(idx);
          if (at > -1) { picked.splice(at, 1); b.classList.remove('on'); }
          else { if (picked.length >= 2) return; picked.push(idx); b.classList.add('on'); }
          confirm.disabled = picked.length !== 2;
        });
      });
      confirm.addEventListener('click', function () {
        E.swapPlayers(game, picked[0], picked[1]);
        result.innerHTML = '<div class="reveal-card"><p style="margin:0">' + t('night_swapped') + ' · ' + t('night_swapped_note') + '</p></div>' + finishBtn();
        bindFinish(result, done);
        confirm.disabled = true;
        $$('.p-btn', body).forEach(function (x) { x.disabled = true; });
        A.sting('troublemaker');
      });
      return;
    }

    /* 酒鬼 */
    if (roleId === 'drunk') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.drunk.name[lang] + '</div>' +
        '<p class="act-note">' + t('night_center_pick') + ' · ' + t('night_swapped_note') + '</p>' +
        centerGrid(lang) +
        '</div><div data-role="result"></div>';
      $$('.c-btn', el).forEach(function (b) {
        b.addEventListener('click', function () {
          E.swapWithCenter(game, actor, Number(b.dataset.c));
          el.querySelector('[data-role="result"]').innerHTML =
            '<div class="reveal-card"><p style="margin:0">' + t('night_swapped') + ' · ' +
            (App.lang === 'zh' ? '你不能查看新身份。' : 'You never see the new card.') + '</p></div>' + finishBtn();
          bindFinish(el.querySelector('[data-role="result"]'), done);
          $$('.c-btn', el).forEach(function (x) { x.disabled = true; });
          A.sting('drunk');
        });
      });
      return;
    }

    /* 失眠者 */
    if (roleId === 'insomniac') {
      el.innerHTML = head + '<div class="act-card">' +
        '<div class="act-title">' + ROLE_MAP.insomniac.name[lang] + '</div>' +
        '</div>' + roleCardHtml(ROLE_MAP[game.hand[actor]], { hideHint: true }) + finishBtn();
      bindFinish(el, done);
      return;
    }

    /* 兜底（无行动角色被误触发） */
    el.innerHTML = head + '<div class="act-card"><p class="act-note">' + t('night_action_ready') + '</p>' +
      roleCardHtml(ROLE_MAP[roleId], { hideHint: true }) + finishBtn() + '</div>';
    bindFinish(el, done);
  }

  function simplePeekHtml(roleId, exclude, lang) {
    return '<div class="act-card">' +
      '<div class="act-title">' + ROLE_MAP[roleId].name[lang] + '</div>' +
      '<p class="act-note">' + t('night_pick_player') + '</p>' +
      playerGrid(App.game.players, exclude, lang) +
      '<button type="button" class="btn-gold wide" data-role="confirm" style="margin-top:12px" disabled>' + t('night_confirm') + '</button>' +
      '</div><div data-role="result"></div>';
  }

  function wirePick(el, done, onPick) {
    const body = el.querySelector('[data-role="grid"]');
    const confirm = el.querySelector('[data-role="confirm"]');
    let sel = -1;
    $$('.p-btn', body).forEach(function (b) {
      b.addEventListener('click', function () {
        sel = Number(b.dataset.p);
        $$('.p-btn', body).forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        confirm.disabled = false;
      });
    });
    confirm.addEventListener('click', function () {
      confirm.disabled = true;
      $$('.p-btn', body).forEach(function (x) { x.disabled = true; });
      onPick(sel);
    });
  }

  function wirePeek(el, done, onPick) {
    wirePick(el, done, function (sel) { onPick(sel); });
  }

  function revealResult(el, roleId, done, stingId) {
    const result = el.querySelector('[data-role="result"]');
    result.innerHTML = roleCardHtml(ROLE_MAP[roleId], { hideHint: true }) + finishBtn();
    bindFinish(result, done);
    if (stingId) A.sting(stingId);
  }

  /* ---------------------------- 夜晚控制 ---------------------------- */
  function nightSkip() {
    if (!App.night.steps.length) return;
    closeHandoff();
    App.night.inAction = false;
    App.night.idx++;
    App.flowToken++;
    A.sting('tab');
    if (App.night.idx >= App.night.steps.length) { goDay(); return; }
    runNight(App.flowToken);
  }

  function nightReplay() {
    const step = App.night.steps[App.night.idx];
    if (!step || App.night.inAction) return;
    V.cancel();
    renderNightStepTitle(step);
    V.say(step.open[App.lang], { lang: App.lang, pitch: 0.9, rate: App.settings.rate });
  }

  function nightPause() {
    App.night.paused = !App.night.paused;
    const btn = $('#btn-night-pause');
    btn.textContent = App.night.paused ? t('night_resume') : t('night_pause');
    if (App.night.paused) { V.cancel(); A.duck(false); return; }
    if (App.night.inAction) return;
    App.flowToken++;
    runNight(App.flowToken);
  }

  /* ---------------------------- 白天 ---------------------------- */
  function goDay() {
    clearInterval(App.day.timer);
    App.day.phase = 'speech';
    App.day.start = rand(App.game.players);
    App.day.order = [];
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < App.game.players; k++) {
        App.day.order.push((App.day.start + k) % App.game.players);
      }
    }
    App.day.idx = 0;
    App.day.left = 30;
    App.day.freeLeft = 60;
    App.day.running = true;
    showScreen('day');
    renderDay();
    startDayTimer();
    A.startAmbience(App.settings.ambScene);
    wait(260).then(function () {
      V.say(t('day_dawn_line') + ' ' + t('day_first_speaker', App.day.start + 1), {
        lang: App.lang, pitch: 1.0, rate: App.settings.rate
      });
    });
  }

  function daySpeaker() {
    return App.day.order[App.day.idx];
  }

  function renderDay() {
    const d = App.day;
    if (d.phase === 'speech') {
      const total = App.game ? App.game.players * 2 : 0;
      const round = Math.floor(d.idx / (App.game ? App.game.players : 1)) + 1;
      $('#day-phase').textContent = t('day_round', round) + ' · ' + (d.idx + 1) + '/' + total;
      $('#day-speaker').textContent = t('day_speaking', daySpeaker() + 1);
      $('#day-hint').textContent = t('day_speech_hint') + ' · ' + t('day_first_speaker', d.start + 1);
      $('#btn-day-next').textContent = t('day_next');
      $('#btn-day-end').classList.remove('hidden');
      $('#day-timer').textContent = fmt(d.left);
      const ratio = d.left / 30;
      ringPaint(ratio, d.left <= 6);
    } else {
      $('#day-phase').textContent = t('day_free_title');
      $('#day-speaker').textContent = t('day_free_hint');
      $('#day-hint').textContent = t('day_timer_hint');
      $('#btn-day-next').classList.add('hidden');
      $('#btn-day-end').classList.add('hidden');
      $('#day-timer').textContent = fmt(d.freeLeft);
      ringPaint(d.freeLeft / 60, d.freeLeft <= 10);
    }
    const btn = $('#btn-day-toggle');
    if (btn) btn.textContent = d.running ? t('day_pause') : t('day_start');
  }

  function fmt(sec) {
    const s = Math.max(0, sec);
    return ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2);
  }

  function ringPaint(ratio, urgent) {
    const ring = $('#day-ring');
    ring.style.strokeDashoffset = String(565.5 * (1 - Math.max(0, Math.min(1, ratio))));
    ring.style.stroke = urgent ? '#b8452f' : 'var(--brass)';
  }

  function startDayTimer() {
    clearInterval(App.day.timer);
    App.day.timer = setInterval(function () {
      if (!App.day.running) return;
      if (App.day.phase === 'speech') {
        App.day.left--;
        if (App.day.left <= 0) { nextSpeaker(true); return; }
      } else {
        App.day.freeLeft--;
        if (App.day.freeLeft <= 0) { App.day.running = false; clearInterval(App.day.timer); startVoting(); return; }
      }
      renderDay();
    }, 1000);
  }

  function nextSpeaker(auto) {
    const d = App.day;
    if (d.phase !== 'speech') return;
    d.idx++;
    if (d.idx >= d.order.length) { startFree(); return; }
    d.left = 30;
    A.sting('tab');
    if (!auto) renderDay();
    renderDay();
  }

  function startFree() {
    const d = App.day;
    d.phase = 'free';
    d.freeLeft = 60;
    d.running = true;
    renderDay();
    V.say(t('day_free_hint'), { lang: App.lang, pitch: 0.95, rate: App.settings.rate });
  }

  function toggleDayTimer() {
    App.day.running = !App.day.running;
    if (App.day.running && !App.day.timer) startDayTimer();
    renderDay();
    if (!App.day.running) V.cancel();
  }

  function resetDayTimer() {
    if (App.day.phase === 'speech') App.day.left = 30;
    else App.day.freeLeft = 60;
    renderDay();
  }

  /* ---------------------------- 投票 ---------------------------- */
  async function startVoting() {
    clearInterval(App.day.timer);
    App.day.running = false;
    if (!App.game) return;
    showScreen('vote');
    App.votes = { idx: 0, cast: {} };
    updateVoteProgress();
    A.sting('vote');
  }

  function updateVoteProgress() {
    const total = App.game ? App.game.players : 0;
    const done = Object.keys(App.votes.cast).length;
    $('#vote-progress').textContent = t('vote_progress', done, total);
    $('#vote-fill').style.width = total ? (done / total) * 100 + '%' : '0%';
    $('#btn-vote-start').disabled = done >= total;
  }

  async function runVoting() {
    if (!App.game) return;
    const token = ++App.flowToken;
    for (let i = 0; i < App.game.players; i++) {
      if (token !== App.flowToken) return;
      if (App.votes.cast[i] !== undefined) continue;
      await openHandoff({
        label: t('vote_handoff', i + 1),
        player: String(i + 1),
        owner: t('handoff_sub_vote'),
        note: t('vote_sub'),
        holdText: t('handoff_hold_short'),
        render: function (el, done) {
          renderVotePanel(el, i, function (target) {
            E.castVote(App.game, i, target);
            App.votes.cast[i] = target;
            A.sting('confirm');
            updateVoteProgress();
            done();
          });
        }
      });
    }
    if (token !== App.flowToken) return;
    await afterVotes();
  }

  function renderVotePanel(el, voter, submit) {
    const lang = App.lang;
    const n = App.game.players;
    let sel = null, abstain = false;

    el.innerHTML = '<div class="act-card">' +
      '<div class="act-title">' + t('vote_pick') + '</div>' +
      '<div class="act-grid" data-role="grid">' +
      Array.from({ length: n }).map(function (_, i) {
        return '<button type="button" class="p-btn" data-p="' + i + '">' + (i + 1) +
          '<small>' + (i === voter ? (lang === 'zh' ? '自己' : 'you') : (lang === 'zh' ? '座位' : 'seat')) + '</small></button>';
      }).join('') +
      '</div>' +
      '<button type="button" class="btn-ghost wide" data-role="abstain" style="margin-top:10px">' + t('vote_abstain') + '</button>' +
      '<button type="button" class="btn-primary wide" data-role="confirm" style="margin-top:10px" disabled>' + t('vote_confirm') + '</button>' +
      '</div>';

    const confirm = el.querySelector('[data-role="confirm"]');
    $$('.p-btn', el).forEach(function (b) {
      b.addEventListener('click', function () {
        abstain = false;
        sel = Number(b.dataset.p);
        $$('.p-btn', el).forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        el.querySelector('[data-role="abstain"]').classList.remove('on');
        confirm.disabled = false;
      });
    });
    el.querySelector('[data-role="abstain"]').addEventListener('click', function (e) {
      abstain = true; sel = null;
      $$('.p-btn', el).forEach(function (x) { x.classList.remove('on'); });
      e.currentTarget.classList.add('on');
      confirm.disabled = false;
    });
    confirm.addEventListener('click', function () {
      confirm.disabled = true;
      submit(abstain ? null : sel);
    });
  }

  async function afterVotes() {
    const token = ++App.flowToken;
    const pre = E.eliminatedByVote(App.game);
    if (pre.cancelled.length) {
      toast(t('vote_prince', pre.cancelled[0] + 1));
      /* 王子被动台词：最高票被赦免 */
      const qp = V.sayQuote ? V.sayQuote('prince', App.lang, { volume: 0.92 }) : null;
      if (qp) await qp;
      if (token !== App.flowToken) return;
    }
    const choices = [];
    const hunters = pre.out.filter(function (i) { return E.effectiveRole(App.game, i) === 'hunter'; });
    if (hunters.length) {
      /* 猎人被动台词：被投出、亮枪前 */
      const qh = V.sayQuote ? V.sayQuote('hunter', App.lang, { volume: 0.92 }) : null;
      if (qh) await qh;
      if (token !== App.flowToken) return;
    }
    for (let k = 0; k < hunters.length; k++) {
      if (token !== App.flowToken) return;
      const h = hunters[k];
      await openHandoff({
        label: t('vote_hunter'),
        player: String(h + 1),
        owner: t('vote_hunter_pick'),
        note: (App.lang === 'zh' ? '你被投出，可以选择一名玩家同死。' : 'You were voted out — take one player with you.'),
        holdText: t('handoff_hold_short'),
        render: function (el, done) {
          el.innerHTML = '<div class="act-card"><div class="act-title">' + t('vote_hunter_pick') + '</div>' +
            playerGrid(App.game.players, [], App.lang) +
            '<button type="button" class="btn-ghost wide" data-role="skip" style="margin-top:10px">' + t('night_skip_action') + '</button>' +
            '<button type="button" class="btn-gold wide" data-role="confirm" style="margin-top:10px" disabled>' + t('night_confirm') + '</button>' +
            '</div>';
          let sel = null;
          const confirm = el.querySelector('[data-role="confirm"]');
          $$('.p-btn', el).forEach(function (b) {
            b.addEventListener('click', function () {
              sel = Number(b.dataset.p);
              $$('.p-btn', el).forEach(function (x) { x.classList.remove('on'); });
              b.classList.add('on');
              confirm.disabled = false;
            });
          });
          confirm.addEventListener('click', function () {
            choices.push({ hunter: h, target: sel });
            done();
          });
          el.querySelector('[data-role="skip"]').addEventListener('click', function () {
            choices.push({ hunter: h, target: null });
            done();
          });
        }
      });
    }
    if (token !== App.flowToken) return;
    const result = E.resolve(App.game, choices);
    App.lastResult = result;
    showScreen('result');
    renderResult();
    const stingName = result.winner === 'good' ? 'win_good' : (result.winner === 'tanner' ? 'win_tanner' : (result.winner === 'fail' ? 'win_tanner' : 'win_wolf'));
    A.sting(stingName);
    const line = result.winner === 'good' ? (App.lang === 'zh' ? '好人阵营胜利。' : 'The village wins.')
      : result.winner === 'tanner' ? (App.lang === 'zh' ? '厌世者独赢。' : 'The Tanner wins alone.')
      : result.winner === 'fail' ? (App.lang === 'zh' ? '全员失败。' : 'Everyone loses.')
      : (App.lang === 'zh' ? '狼人阵营胜利。' : 'The Wolves win.');
    if (App.game && App.game.cursedWolf !== null && App.game.cursedWolf !== undefined) {
      /* 受诅咒者被动台词：被狼投中，已归狼队 */
      const qc = V.sayQuote ? V.sayQuote('cursed', App.lang, { volume: 0.92 }) : null;
      if (qc) { const stc = await qc; if (stc === 'stale') return; }
    }
    if (result.winner === 'tanner') {
      /* 厌世者被动台词：唯一被投出、独赢 */
      const qt = V.sayQuote ? V.sayQuote('tanner', App.lang, { volume: 0.92 }) : null;
      if (qt) { const stt = await qt; if (stt === 'stale') return; }
    }
    V.say(line, { lang: App.lang, pitch: 0.9, rate: App.settings.rate });
    setTimeout(maybeShowInstallTip, 2400);
  }

  /* ---------------------------- 结算 ---------------------------- */
  function renderResult() {
    const r = App.lastResult;
    if (!r) return;
    const lang = App.lang;
    const hero = $('#result-hero');
    const cls = r.winner === 'wolf' ? 'wolf' : (r.winner === 'tanner' || r.winner === 'fail' ? 'tanner' : '');
    hero.className = 'result-hero ' + cls;

    const titleMap = { good: t('result_good'), wolf: t('result_wolf'), tanner: t('result_tanner'), fail: t('result_fail') };
    const subMap = {
      good: t('result_sub_good'), wolf: t('result_sub_wolf'), tanner: t('result_sub_tanner'), fail: t('result_sub_fail')
    };
    const deadTxt = r.dead.length
      ? r.dead.map(function (i) { return (i + 1) + (lang === 'zh' ? ' 号' : ''); }).join(' · ')
      : t('vote_none_out');

    let emblems = '';
    if (r.winner === 'good') {
      emblems = '<span class="re">' + roleIconHtml('villager', '#e8cf9b', 26) + '</span>';
    } else if (r.winner === 'wolf') {
      emblems = '<span class="re">' + roleIconHtml('werewolf', '#e8cf9b', 26) + '</span>';
    } else if (r.winner === 'tanner') {
      emblems = '<span class="re">' + roleIconHtml('tanner', '#e8cf9b', 26) + '</span>';
    } else {
      emblems = '<span class="re">' + D.getRoleSvg('moon', '#e8cf9b', 26) + '</span>';
    }

    hero.innerHTML = '<p class="result-kicker">VERDICT</p>' +
      '<h2 class="result-title">' + (titleMap[r.winner] || t('result_title')) + '</h2>' +
      '<p class="result-sub">' + (subMap[r.winner] || '') + '</p>' +
      '<div class="result-emblems">' + emblems + '</div>' +
      '<p class="result-sub" style="margin-top:10px">' + t('vote_out') + '：' + deadTxt +
      (r.cancelled && r.cancelled.length ? ' · ' + t('vote_prince', r.cancelled[0] + 1) : '') + '</p>';

    let body = '<div class="result-section"><h3>' + t('vote_tally') + '</h3><div class="player-table">';
    r.players.forEach(function (p) {
      const initRole = ROLE_MAP[p.initial];
      const finRole = ROLE_MAP[p.final];
      const teamKey = p.team === 'wolf' ? 'wolf' : (p.team === 'good' ? 'good' : (p.team === 'bad' ? 'bad' : 'none'));
      body += '<div class="prow' + (p.dead ? ' dead' : '') + '">' +
        '<span class="pnum">' + (p.index + 1) + '</span>' +
        '<div class="pmain"><div class="pname">' + finRole.name[lang] +
          '<span class="tag ' + teamKey + '">' + D.FACTIONS[teamKey][lang] + '</span>' +
          (p.effective !== p.final ? '<span class="tag">→ ' + ROLE_MAP[p.effective].name[lang] + '</span>' : '') +
          (p.cursed ? '<span class="tag wolf">' + (lang === 'zh' ? '受诅咒变狼' : 'Cursed→Wolf') + '</span>' : '') +
          (p.piwolf ? '<span class="tag wolf">' + (lang === 'zh' ? '变狼' : 'Became Wolf') + '</span>' : '') +
          (p.dead ? '<span class="tag">' + t('result_dead') + '</span>' : '') +
        '</div>' +
        '<div class="psub">' + t('result_initial') + '：' + initRole.name[lang] +
          (p.final !== p.initial ? ' → ' + t('result_final') + '：' + finRole.name[lang] : '') +
          ' · ' + (p.votedFor === null ? t('vote_abstain') : (lang === 'zh' ? '投给 ' + (p.votedFor + 1) + ' 号' : 'voted ' + (p.votedFor + 1))) +
        '</div></div>' +
        '<div class="pvotes"><b>' + p.votes + '</b>' + (lang === 'zh' ? '票' : '') + '</div></div>';
    });
    body += '</div></div>';

    if (r.hunterShots && r.hunterShots.length) {
      body += '<div class="result-section"><h3>' + t('vote_hunter') + '</h3>' +
        r.hunterShots.map(function (c) { return '<p class="log-item">' + t('vote_hunter_line', c.hunter + 1, c.target + 1) + '</p>'; }).join('') + '</div>';
    }

    body += '<div class="result-section"><h3>' + t('night_center') + '</h3><div class="player-table">' +
      r.center.map(function (id, i) {
        return '<div class="prow"><span class="pnum">' + (i + 1) + '</span><div class="pmain"><div class="pname">' +
          ROLE_MAP[id].name[lang] + '</div><div class="psub">' + t('result_final') + '</div></div>' +
          '<div class="pvotes">' + D.FACTIONS[ROLE_MAP[id].faction][lang] + '</div></div>';
      }).join('');
    if (r.extraWolf) {
      body += '<div class="prow"><span class="pnum">+</span><div class="pmain"><div class="pname">' +
        ROLE_MAP[r.extraWolf].name[lang] + '</div><div class="psub">' + t('night_extra_wolf') + '</div></div>' +
        '<div class="pvotes">' + D.FACTIONS[ROLE_MAP[r.extraWolf].faction][lang] + '</div></div>';
    }
    body += '</div></div>';

    body += '<div class="result-section"><h3>' + t('result_log') + '</h3><div class="log-list">' +
      (App.game.log.length
        ? App.game.log.map(function (l) { return '<p class="log-item">' + E.describeLog(l, lang) + '</p>'; }).join('')
        : '<p class="log-item">' + t('result_no_log') + '</p>') +
      '</div></div>';

    $('#result-body').innerHTML = body;
    A.startAmbience(App.settings.ambScene);
  }

  /* ---------------------------- 角色卡 ---------------------------- */
  function galleryRoles() {
    if (App.cardsMode === 'all') return Cards.cardListFor(null, 'all');
    const list = Cards.cardListFor(App.counts, 'current');
    return list.length ? list : Cards.cardListFor(null, 'all');
  }

  let gallerySeq = 0;
  function renderGallery() {
    const box = $('#card-gallery');
    const list = galleryRoles();
    const seq = ++gallerySeq;
    const report = Cards.fitReport(list.length || 12);
    $('#cards-fit').innerHTML = t('cards_count', list.length) + ' · ' +
      (report.inside ? '<b>' + t('cards_fit_ok') + '</b>' : t('cards_fit_small')) +
      ' · ' + report.cols + '×' + report.rows;

    if (!list.length) { box.innerHTML = '<p class="micro">' + t('cards_empty') + '</p>'; return; }
    box.innerHTML = '';
    list.forEach(function (role) {
      const wrap = document.createElement('button');
      wrap.type = 'button';
      wrap.className = 'gallery-item';
      wrap.setAttribute('aria-label', role.name[App.lang]);
      const cv = document.createElement('canvas');
      cv.width = 640; cv.height = 896;
      wrap.appendChild(cv);
      wrap.addEventListener('click', function () { openLightbox(role); });
      box.appendChild(wrap);
    });

    let idx = 0;
    const step = function () {
      if (seq !== gallerySeq) return;
      if (idx >= list.length) return;
      const role = list[idx];
      const canvas = $$('.gallery-item canvas', box)[idx];
      idx++;
      if (!canvas) { setTimeout(step, 16); return; }
      Cards.renderCard(role, 640, 896, App.lang).then(function (cv) {
        if (seq !== gallerySeq) return;
        canvas.width = cv.width; canvas.height = cv.height;
        canvas.getContext('2d').drawImage(cv, 0, 0);
        cv.width = 0; cv.height = 0;
        setTimeout(step, 14);
      }).catch(function () { setTimeout(step, 14); });
    };
    setTimeout(step, 26);
  }

  function openLightbox(role) {
    const stage = $('#lb-stage');
    stage.innerHTML = '';
    $('#lightbox').classList.remove('hidden');
    Cards.renderCard(role, 1000, 1400, App.lang).then(function (cv) { stage.appendChild(cv); });
    $('#lb-save').onclick = function () { saveCardPng(role); };
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1200);
  }

  function stamp() {
    const d = new Date();
    return d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
  }

  function saveCardPng(role) {
    Cards.renderCard(role, 1240, 1736, App.lang).then(function (cv) {
      cv.toBlob(function (blob) {
        downloadBlob(blob, '壹夜狼-' + role.name.zh + '-' + stamp() + '.png');
        toast(t('cards_saved'));
      }, 'image/png');
    });
  }

  async function exportA4() {
    const list = galleryRoles();
    if (!list.length) { toast(t('cards_empty')); return; }
    toast(t('cards_exporting'));
    try {
      const out = await Cards.renderSheet(list, { lang: App.lang, scale: 1 });
      const blob = await new Promise(function (res) { out.canvas.toBlob(res, 'image/png'); });
      out.canvas.width = 0; out.canvas.height = 0;
      downloadBlob(blob, '壹夜狼-角色卡-A4-' + stamp() + '.png');
      toast(t('cards_saved'));
    } catch (e) {
      toast('Export failed: ' + (e && e.message ? e.message : e));
    }
  }

  async function printA4() {
    const list = galleryRoles();
    if (!list.length) { toast(t('cards_empty')); return; }
    try {
      const out = await Cards.renderSheet(list, { lang: App.lang, scale: 1 });
      const data = out.canvas.toDataURL('image/png');
      out.canvas.width = 0; out.canvas.height = 0;
      const w = window.open('', '_blank');
      if (!w) {
        $('#lb-stage').innerHTML = '<img src="' + data + '" style="max-width:100%;max-height:100%" alt="A4" />';
        $('#lightbox').classList.remove('hidden');
        $('#lb-save').onclick = function () { downloadBlob(dataURLtoBlob(data), '壹夜狼-角色卡-A4-' + stamp() + '.png'); };
        toast(t('cards_print_blocked'));
        return;
      }
      w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>壹夜狼 · A4</title>' +
        '<style>@page{size:A4;margin:0}html,body{margin:0;padding:0;background:#fff}img{display:block;width:210mm;height:297mm}</style>' +
        '</head><body><img src="' + data + '" onload="setTimeout(function(){window.print()},260)"></body></html>');
      w.document.close();
    } catch (e) {
      toast('Print failed: ' + (e && e.message ? e.message : e));
    }
  }

  function dataURLtoBlob(dataURL) {
    const parts = dataURL.split(',');
    const mime = parts[0].match(/:(.*?);/)[1];
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function renderRules() {
    $('#rules-list').innerHTML = D.RULES[App.lang].map(function (row) {
      return '<div class="rule-item"><h4>' + row[0] + '</h4><p>' + row[1] + '</p></div>';
    }).join('');
  }

  /* 结束当前局并回到配板（各模式下共用） */
  function quitToSetup() {
    App.flowToken++;
    App.narration.token++;
    clearInterval(App.narration.timer);
    clearInterval(App.day.timer);
    V.cancel();
    closeHandoff();
    A.stopAmbience();
    A.duck(false);
    App.game = null;
    App.lastResult = null;
    showScreen('setup');
    renderSetup();
  }

  /* ---------------------------- 事件 ---------------------------- */
  function bindEvents() {
    $('#btn-rs-close').addEventListener('click', closeRoleSheet);
    $('#role-sheet').addEventListener('click', function (e) {
      if (e.target === $('#role-sheet')) closeRoleSheet();
    });
    bindDialog();
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('#dlg').classList.contains('hidden')) { closeDlg(false); return; }
      closeRoleSheet();
    });

    $('#btn-lang').addEventListener('click', function () {
      App.lang = App.lang === 'zh' ? 'en' : 'zh';
      A.sting('tab');
      applyI18n();
      repaintDlg();
      if (App.screen === 'night') {
        const step = App.night.steps[App.night.idx];
        if (step) renderNightStepTitle(step);
      }
      if (App.screen === 'vote') updateVoteProgress();
    });

    $('#btn-sound').addEventListener('click', function () {
      const next = !A.muted;
      A.setMuted(next);
      if (!next) { A.ensure(); A.startAmbience(App.settings.ambScene); A.sting('tab'); }
      if (next) V.cancel();
      $('#btn-sound').setAttribute('aria-pressed', next ? 'false' : 'true');
      toast(next ? t('sound_off') : t('sound_on'));
    });

    $$('.tab').forEach(function (b) {
      b.addEventListener('click', function () { A.sting('tab'); showScreen(b.dataset.tab); });
    });

    $('#btn-p-minus').addEventListener('click', function () {
      if (App.players <= 3) return;
      App.players--;
      App.presetId = detectPreset() || 'custom';
      A.sting('tab'); renderSetup(); savePrefs();
    });
    $('#btn-p-plus').addEventListener('click', function () {
      if (App.players >= 10) return;
      App.players++;
      App.presetId = detectPreset() || 'custom';
      A.sting('tab'); renderSetup(); savePrefs();
    });

    $('#btn-reset-deck').addEventListener('click', function () {
      const id = detectPreset() || App.presetId;
      const target = D.PRESETS.find(function (p) { return p.id === id; }) ||
        D.PRESETS.find(function (p) { return p.players === App.players; }) || D.PRESETS[3];
      applyPreset(target.id);
      renderSetup(); savePrefs();
      toast(t('toast_reset'));
    });

    $('#btn-clear-deck').addEventListener('click', function () {
      App.counts = {};
      App.presetId = 'custom';
      renderSetup(); savePrefs();
    });

    $('#btn-deal').addEventListener('click', async function () {
      A.ensure(); A.sting('confirm');
      V.stopPreview();
      /* 先让音色包就绪（最多等 8 秒，超时就先用系统语音顶上） */
      const btn = this;
      if (btn.dataset.busy === '1') return;
      btn.dataset.busy = '1';
      try {
        await Promise.race([ensureVoice(true), wait(8000)]);
      } finally {
        btn.dataset.busy = '';
      }
      if (App.mode === 'narration') startNarration();
      else startGame();
    });

    $('#btn-mode-chip').addEventListener('click', async function () {
      A.sting('tab');
      const live = ['night', 'day', 'vote', 'narrate'].indexOf(App.screen) > -1;
      if (live && !(await askConfirm('', { msgKey: 'adv_restart_confirm' }))) return;
      quitToSetup();
      openModeGate();
    });

    $$('#vg-mode .vg-opt').forEach(function (b) {
      b.addEventListener('click', function () {
        App.selMode = b.dataset.mode;
        A.sting('tab');
        syncGate();
      });
    });
    $('#vg-go').addEventListener('click', function () {
      if (commitVersion()) A.sting('confirm');
    });

    const abandon = $('#btn-abandon');
    if (abandon) {
      abandon.addEventListener('click', async function () {
        A.sting('tab');
        if (!(await askConfirm('', { msgKey: 'adv_restart_confirm' }))) return;
        quitToSetup();
      });
    }

    bindMuteBtn($('#btn-mute'));
    bindMuteBtn($('#btn-mute-night'));

    $('#btn-narr-pause').addEventListener('click', narrPause);
    $('#btn-narr-next').addEventListener('click', function () { narrJump(1); });
    $('#btn-narr-prev').addEventListener('click', function () { narrJump(-1); });
    $('#btn-narr-exit').addEventListener('click', async function () {
      if (!(await askConfirm('', { msgKey: 'narr_exit_confirm' }))) return;
      App.narration.token++;
      clearInterval(App.narration.timer);
      V.cancel();
      A.stopAmbience();
      showScreen('setup');
    });
    $('#btn-narr-replay').addEventListener('click', function () { startNarration(); });
    $('#btn-narr-config').addEventListener('click', function () {
      App.narration.token++;
      clearInterval(App.narration.timer);
      V.cancel();
      A.stopAmbience();
      showScreen('setup');
    });
    $('#btn-narr-mode').addEventListener('click', function () { openModeGate(); });

    $('#set-voice').addEventListener('change', function (e) {
      App.settings.voice = e.target.checked;
      V.enabled = e.target.checked;
      if (!e.target.checked) V.cancel();
      toast(e.target.checked ? t('toast_voice_on') : t('toast_voice_off'));
      savePrefs();
    });
    $('#set-rate').addEventListener('input', function (e) {
      App.settings.rate = Number(e.target.value);
      V.rate = App.settings.rate;
      $('#out-rate').textContent = App.settings.rate.toFixed(2) + '×';
      savePrefs();
    });
    const pace = $('#set-pace');
    if (pace) {
      pace.addEventListener('input', function (e) {
        App.settings.paceSec = Number(e.target.value);
        $('#out-pace').textContent = App.settings.paceSec + 's';
        savePrefs();
      });
    }
    $('#set-wait').addEventListener('input', function (e) {
      App.settings.waitSec = Number(e.target.value);
      $('#out-wait').textContent = App.settings.waitSec + 's';
    const paceEl = $('#set-pace');
    if (paceEl) {
      paceEl.value = App.settings.paceSec;
      $('#out-pace').textContent = App.settings.paceSec + 's';
    }
      savePrefs();
    });
    $('#set-lone').addEventListener('change', function (e) { App.settings.loneWolf = e.target.checked; savePrefs(); });
    $('#set-showdeck').addEventListener('change', function (e) { App.settings.showDeck = e.target.checked; savePrefs(); });
    $('#set-amb').addEventListener('input', function (e) {
      App.settings.amb = Number(e.target.value);
      App.settings.volAmb = App.settings.amb;
      $('#out-amb').textContent = Math.round(App.settings.amb * 100) + '%';
      $('#vol-amb').value = App.settings.volAmb;
      $('#out-vol-amb').textContent = Math.round(App.settings.volAmb * 100) + '%';
      A.setLevels({ amb: App.settings.amb });
      savePrefs();
    });
    [['vol-voice', 'volVoice', 'out-vol-voice'], ['vol-sfx', 'volSfx', 'out-vol-sfx'], ['vol-amb', 'volAmb', 'out-vol-amb']].forEach(function (cfg) {
      $('#' + cfg[0]).addEventListener('input', function (e) {
        App.settings[cfg[1]] = Number(e.target.value);
        $('#' + cfg[2]).textContent = Math.round(App.settings[cfg[1]] * 100) + '%';
        A.setLevels({ voice: App.settings.volVoice, sfx: App.settings.volSfx, amb: App.settings.volAmb });
        savePrefs();
      });
    });
    $('#btn-test-mix').addEventListener('click', function () { A.ensure(); A.testMix(); });

    $('#btn-night-exit').addEventListener('click', async function () {
      if (!(await askConfirm('', { msgKey: 'night_exit_confirm' }))) return;
      App.flowToken++;
      V.cancel();
      closeHandoff();
      A.stopAmbience();
      resetNight();
      showScreen('setup');
    });
    $('#btn-night-pause').addEventListener('click', nightPause);
    $('#btn-night-replay').addEventListener('click', nightReplay);
    $('#btn-night-skip').addEventListener('click', nightSkip);

    $('#btn-day-toggle').addEventListener('click', toggleDayTimer);
    $('#btn-day-reset').addEventListener('click', resetDayTimer);
    $('#btn-day-next').addEventListener('click', function () { nextSpeaker(false); });
    $('#btn-day-end').addEventListener('click', function () { startFree(); });
    $('#btn-go-vote').addEventListener('click', function () { A.sting('vote'); startVoting(); });
    $('#btn-vote-start').addEventListener('click', function () { runVoting(); });

    $('#btn-again').addEventListener('click', function () { startGame(); });
    $('#btn-back').addEventListener('click', function () {
      V.cancel();
      A.stopAmbience();
      clearInterval(App.day.timer);
      App.day.running = false;
      resetNight();
      showScreen('setup');
    });

    $$('#cards-mode .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        App.cardsMode = b.dataset.mode;
        $$('#cards-mode .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        renderGallery();
      });
    });
    $('#btn-dl-a4').addEventListener('click', exportA4);
    $('#btn-print').addEventListener('click', printA4);
    $('#lb-close').addEventListener('click', function () { $('#lightbox').classList.add('hidden'); });

    const closeInstall = function () { $('#install').classList.add('hidden'); };
    $('#btn-install-close').addEventListener('click', closeInstall);
    $('#install').addEventListener('click', function (e) { if (e.target.id === 'install') closeInstall(); });
    const installBtn = $('#btn-install');
    if (installBtn) installBtn.addEventListener('click', showInstallSheet);

    const unlock = function () {
      A.ensure();
      if (A.running) A.startAmbience(App.settings.ambScene);
      window.removeEventListener('pointerdown', unlock);
    };
    window.addEventListener('pointerdown', unlock);

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('#lightbox').classList.contains('hidden')) $('#lightbox').classList.add('hidden');
    });

    /* 切后台/锁屏：停人声、停白噪音、停试听；回来只在「仍在播报」时续播。
       之前无条件 resume，退出本剧后锁屏回来会把最后一句重播一遍。 */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (V.speaking) V.pause();
        V.stopPreview();
        A.hiddenResume = !!(A.running && !A.bedMuted && !A.bedPaused);
        if (A.hiddenResume) A.pauseBed();
        A.sleepCtx();
      } else {
        if (V.speaking || A.running) A.wakeCtx();
        if (V.speaking) V.resume();
        if (A.hiddenResume && A.running && !A.bedMuted) A.resumeBed();
        A.hiddenResume = false;
      }
    });

    // 从后台/缓存恢复也算重新进入：强制再选一次模式
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) openModeGate();
    });
  }

  /* ---------------------------- PWA ---------------------------- */
  let deferredPrompt = null;
  function showInstallSheet() {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) && !root.MSStream;
    $('#install-detail').textContent = ios ? t('install_ios') : t('install_android');
    $('#install').classList.remove('hidden');
  }

  /* 原生壳（APK）里不注册 Service Worker：资源全在包内，避免更新后命中旧缓存 */
  const IS_APP = (function () {
    try { return location.host === 'app.local' || !!window.__ONUW_APP; } catch (e) { return false; }
  })();

  function setupPWA() {
    if (IS_APP) return;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
    });
    window.addEventListener('appinstalled', function () {
      toast(t('toast_install'));
      deferredPrompt = null;
    });
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
          /* 每次进页主动查一次新版 SW（旧设备上 SW 更新被浏览器节流时也能尽快拿到新版） */
          try { reg.update(); } catch (e) {}
        }).catch(function () {});
        try {
          if (!window.__onuwSwHooked) {
            window.__onuwSwHooked = true;
            var hadCtrl = !!navigator.serviceWorker.controller;
            navigator.serviceWorker.addEventListener('controllerchange', function () {
              /* 旧 SW 被新 SW 顶掉：当前页面跑的仍是旧代码 → 在首页时自动重载一次到新版 */
              if (!hadCtrl) return;
              try {
                if (App.screen !== 'home') return;
                if (sessionStorage.getItem('onuw.sw-reloaded') === '1') return;
                sessionStorage.setItem('onuw.sw-reloaded', '1');
              } catch (e) {}
              try { location.reload(); } catch (e) {}
            });
          }
        } catch (e) {}
      });
    }
    try {
      if (!localStorage.getItem('onuw.install.tip') && !window.matchMedia('(display-mode: standalone)').matches) {
        setTimeout(function () { App._installTipReady = true; }, 12000);
      }
    } catch (e) {}
  }

  function maybeShowInstallTip() {
    try {
      if (!App._installTipReady) return;
      if (localStorage.getItem('onuw.install.tip')) return;
      if (window.matchMedia('(display-mode: standalone)').matches) return;
      localStorage.setItem('onuw.install.tip', '1');
      showInstallSheet();
    } catch (e) {}
  }

  /* ---------------------------- 自检 ---------------------------- */
  function selfTest() {
    const out = { ok: true, i18n: {}, presets: [], sim: {}, rules: {}, layout: {}, audio: {} };

    const zhKeys = Object.keys(T.zh), enKeys = Object.keys(T.en);
    const missEn = zhKeys.filter(function (k) { return !(k in T.en); });
    const missZh = enKeys.filter(function (k) { return !(k in T.zh); });
    out.i18n = { zhCount: zhKeys.length, enCount: enKeys.length, missingEn: missEn, missingZh: missZh };
    if (missEn.length || missZh.length) out.ok = false;

    D.PRESETS.forEach(function (p) {
      const v = E.validate(p.counts, p.players);
      out.presets.push({ id: p.id, players: p.players, ok: v.ok, total: v.total, need: v.need, errors: v.errors });
      if (!v.ok) out.ok = false;
    });

    const pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
    let simOk = 0, simBad = [];
    for (let g = 0; g < 260; g++) {
      const preset = D.PRESETS[g % D.PRESETS.length];
      const game = E.createGame({ players: preset.players, counts: preset.counts, loneWolf: true, showDeck: true });
      const steps = E.buildSteps(game);

      steps.forEach(function (step) {
        if (step.type !== 'role') return;
        const actors = E.actorsFor(game, step.roleId);
        actors.forEach(function (actor) {
          const others = [];
          for (let i = 0; i < game.players; i++) if (i !== actor) others.push(i);
          const r = step.roleId;
          if (r === 'sentinel' && others.length) E.setShield(game, actor, pick(others));
          else if (r === 'doppelganger' && others.length) E.setDoppel(game, actor, pick(others));
          else if (r === 'werewolf') { if (E.wolfCardPlayers(game).length === 1) E.peekCenter(game, actor, rand(3)); }
          else if (r === 'alphawolf' && others.length) E.swapExtraWolf(game, pick([actor].concat(others)));
          else if (r === 'mysticwolf' && others.length) { const t2 = pick(others); if (E.canTarget(game, t2)) E.viewPlayer(game, actor, t2); }
          else if (r === 'seer') {
            if (Math.random() < 0.5 && others.length) { const t2 = pick(others); if (E.canTarget(game, t2)) E.viewPlayer(game, actor, t2); }
            else { E.peekCenter(game, actor, rand(3)); if (Math.random() < 0.5) E.peekCenter(game, actor, rand(3)); }
          } else if (r === 'apprentice') E.peekCenter(game, actor, rand(3));
          else if (r === 'pi') {
            const a = pick(others);
            if (E.canTarget(game, a)) {
              const id = E.viewPlayer(game, actor, a);
              if (D.WOLF_ROLES.indexOf(id) > -1) E.markPiwolf(game, actor);
              else {
                const rest = others.filter(function (x) { return x !== a; });
                const b = pick(rest);
                if (b !== undefined && E.canTarget(game, b)) {
                  const id2 = E.viewPlayer(game, actor, b);
                  if (D.WOLF_ROLES.indexOf(id2) > -1) E.markPiwolf(game, actor);
                }
              }
            }
          } else if (r === 'robber') { const t2 = pick(others); if (E.canTarget(game, t2)) E.swapPlayers(game, actor, t2); }
          else if (r === 'witch') {
            E.peekCenter(game, actor, rand(3));
            const t2 = pick(others);
            if (E.canTarget(game, t2)) E.swapWithCenter(game, t2, rand(3));
          } else if (r === 'idiot') { if (others.length) E.rotateOthers(game, actor, Math.random() < 0.5 ? 1 : -1); }
          else if (r === 'troublemaker') {
            const a = pick(others);
            const b = pick(others.filter(function (x) { return x !== a; }));
            if (a !== undefined && b !== undefined) E.swapPlayers(game, a, b);
          } else if (r === 'drunk') E.swapWithCenter(game, actor, rand(3));
          else if (r === 'insomniac') E.viewPlayer(game, actor, actor);
        });
      });

      for (let v = 0; v < game.players; v++) {
        E.castVote(game, v, Math.random() < 0.1 ? null : rand(game.players));
      }
      const res = E.resolve(game, []);

      const sorted = function (arr) { return arr.slice().sort().join(','); };
      const cardsNow = game.hand.concat(game.center);
      if (game.extraWolf) cardsNow.push(game.extraWolf);
      const init = game.deck.slice();
      if (game.extraWolf) init.push('werewolf');
      const okHand = game.hand.length === game.players && game.hand.every(function (x) { return !!ROLE_MAP[x]; });
      const okCenter = game.center.length === 3;
      const okCards = sorted(cardsNow) === sorted(init);
      const okWinner = ['good', 'wolf', 'tanner', 'fail'].indexOf(res.winner) > -1;
      if (okHand && okCenter && okCards && okWinner) simOk++;
      else simBad.push({ preset: preset.id, okHand: okHand, okCenter: okCenter, okCards: okCards, okWinner: okWinner });
    }
    out.sim = { total: 260, ok: simOk, bad: simBad.slice(0, 5) };
    if (simOk !== 260) out.ok = false;

    /* 定点：三种胜负情况 */
    const mk = function (hand, votes, center) {
      const counts = {};
      hand.concat(center || ['villager', 'villager', 'villager']).forEach(function (r) { counts[r] = (counts[r] || 0) + 1; });
      const g = E.createGame({ players: hand.length, counts: counts, loneWolf: true });
      g.hand = hand.slice();
      g.center = (center || ['villager', 'villager', 'villager']).slice();
      g.initialHand = hand.slice();
      g.initialCenter = g.center.slice();
      g.extraWolf = null;
      Object.keys(votes).forEach(function (k) { E.castVote(g, Number(k), votes[k]); });
      return E.resolve(g, []);
    };
    const goodNoWolf = mk(['villager', 'seer', 'villager'], { 0: null, 1: null, 2: null });
    const failNoWolf = mk(['villager', 'seer', 'villager'], { 0: 1, 1: 0, 2: 0 });
    const wolfOut = mk(['werewolf', 'villager', 'seer'], { 0: 1, 1: 0, 2: 0 });
    const noWolfOut = mk(['werewolf', 'villager', 'seer'], { 0: 1, 1: 2, 2: 1 });
    const allTie = mk(['werewolf', 'villager', 'seer'], { 0: 1, 1: 2, 2: 0 });
    const tannerWin = mk(['tanner', 'villager', 'werewolf'], { 0: 1, 1: 0, 2: 0 });
    const minionOnlyGood = mk(['minion', 'villager', 'seer'], { 0: 1, 1: 0, 2: 0 });
    const minionOnlyWolf = mk(['minion', 'villager', 'seer'], { 0: 1, 1: 2, 2: 1 });
    const princeSafe = mk(['prince', 'villager', 'werewolf'], { 0: 1, 1: 0, 2: 0 });
    const cursedWolfOut = mk(['werewolf', 'cursed', 'villager'], { 0: 1, 1: 0, 2: 1 });

    out.rules = {
      noWolfAllAbstain: goodNoWolf.winner === 'good',
      noWolfGoodOut: failNoWolf.winner === 'fail',
      wolfOut: wolfOut.winner === 'good',
      noWolfOut: noWolfOut.winner === 'wolf',
      allTieFail: allTie.winner === 'fail',
      tannerAlone: tannerWin.winner === 'tanner',
      minionOnlyGood: minionOnlyGood.winner === 'good',
      minionOnlyWolf: minionOnlyWolf.winner === 'wolf',
      princeNotOut: princeSafe.dead.length === 0,
      cursedBecomesWolf: cursedWolfOut.winner !== 'wolf'
    };
    Object.keys(out.rules).forEach(function (k) { if (!out.rules[k]) out.ok = false; });

    const fails = [];
    for (let n = 1; n <= 30; n++) {
      const r = Cards.fitReport(n);
      if (!r.inside) fails.push(r);
    }
    out.layout = { tested: 30, fails: fails, sample: Cards.fitReport(13) };
    if (fails.length) out.ok = false;

    out.audio = {
      ctxCreated: !!A.ctx,
      duckingWired: !!A.foleyGain && !!A.ambGain && !!A.sfxGain,
      voiceSupported: V.supported,
      zhVoice: V.picked && V.picked.zh ? V.picked.zh.name : null,
      enVoice: V.picked && V.picked.en ? V.picked.en.name : null,
      voiceEnabled: V.enabled
    };

    return out;
  }

  /* ---------------------------- 启动 ---------------------------- */
  function boot() {
    const loaded = loadPrefs();
    if (!loaded || !Object.keys(App.counts).length) {
      applyPreset('p6');
      App.players = 6;
    }
    normalizeVoice();          /* 老档案 / 无效 id 一律回默认音色 */
    V.enabled = App.settings.voice;
    V.rate = App.settings.rate;
    A.levels.amb = App.settings.amb;
    A.levels.sfx = App.settings.volSfx;
    A.levels.voice = App.settings.volVoice;
    V.init();

    bindEvents();
    bindVoiceReset();
    applyI18n();
    showScreen('setup');
    setupPWA();
    A.stopAmbience();

    /* 版本号：网页与 APK 同一常量，装完能一眼核对 */
    const verEl = $('#app-ver');
    if (verEl) verEl.textContent = 'v' + (D.APP_VER || '');

    openModeGate();

    /* 先拉当前音色的清单，再把 16 个清单全预取（每份约 2KB），保证切换即响 */
    V.loadPack(App.settings.voicePack).then(function (ok) {
      if (ok) paintVoiceState(t('voice_pack_ready'), true);
    });
    V.prefetchManifests((D.VOICE_PACKS || []).map(function (v) { return v.id; }));

    document.addEventListener('touchstart', function once() {
      A.ensure();
      document.removeEventListener('touchstart', once);
    }, { once: true, passive: true });

    root.__onuw = {
      App: App, Engine: E, Audio: A, Voice: V, Cards: Cards, Data: D,
      selfTest: selfTest, startGame: startGame, exportA4: exportA4
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
