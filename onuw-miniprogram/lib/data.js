/* =========================================================================
   壹夜狼 · 月蚀议会 — 数据层
   严格依据官方《壹夜狼》28 张牌说明卡（0227 版）：
   22 种身份、17 幕夜序、三种胜负情况、白天两轮发言 + 一分钟自由讨论。
   ========================================================================= */
const __HOST = (typeof module !== 'undefined' && module.exports) ? (module.exports = {}) : null;

(function (root) {
  'use strict';

  /* faction: good=好人 / wolf=狼人 / bad=爪牙 / none=无阵营
     order:   官方夜晚睁眼顺序（0 = 夜间不睁眼） */
  /* 应用版本（网页与 APK 共用；APK 打包时 versionName 必须一致） */
  const APP_VER = '1.0.18';

  const ROLES = [
    {
      id: 'villager', sort: 1, faction: 'good', order: 0, max: 3, action: null,
      name: { zh: '村民', en: 'Villager' },
      desc: { zh: '不能睁眼，晚上好好睡一觉吧！', en: 'You do not wake. Sleep well tonight!' },
      hint: { zh: '无夜间行动。白天靠发言和投票把狼投出去。', en: 'No night action. Talk and vote the Wolves out.' },
      quote: { zh: '唔——睡得真香', en: 'Mmm… sleeping so well.' },
      voice: { pitch: 1.04, rate: 1.02 }
    },
    {
      id: 'troublemaker', sort: 2, faction: 'good', order: 150, max: 1, action: 'troublemaker',
      name: { zh: '捣蛋鬼', en: 'Troublemaker' },
      desc: { zh: '在夜晚交换除你以外其他两名玩家的身份。', en: 'At night, swap the cards of two other players.' },
      hint: { zh: '点除你之外的两名玩家，交换他们的身份牌，不能查看。', en: 'Pick two players other than yourself and swap their cards, without looking.' },
      quote: { zh: '嘿嘿嘿嘿。', en: 'Hehehehe.' },
      voice: { pitch: 1.52, rate: 1.12 }
    },
    {
      id: 'drunk', sort: 3, faction: 'good', order: 160, max: 1, action: 'drunk',
      name: { zh: '酒鬼', en: 'Drunk' },
      desc: { zh: '在夜晚将你的身份与中场 3 个身份中的 1 个进行交换，你不能查看你的新身份。', en: 'At night, swap your card with one of the three center cards, without looking at your new card.' },
      hint: { zh: '点一张中心牌交换，不能查看换来的身份。', en: 'Pick one center card and swap blindly.' },
      quote: { zh: '嗝——我的牌呢？', en: 'Hic — where is my card?' },
      voice: { pitch: 0.76, rate: 0.84 }
    },
    {
      id: 'werewolf', sort: 4, faction: 'wolf', order: 40, max: 4, action: 'wolves', group: true,
      name: { zh: '狼人', en: 'Werewolf' },
      desc: { zh: '在夜晚确认队友，若你是唯一的狼人，你可查看中场 3 个身份中的 1 个。', en: 'At night, confirm your pack. If you are the only Werewolf, you may look at one center card.' },
      hint: { zh: '睁眼与同伴相认；只有你一个狼时，可从中间三张里选一张看。', en: 'Wake and meet your pack; if you are the only Wolf, pick one of the three center cards.' },
      quote: { zh: '嗷呜——', en: 'Awooo —' },
      voice: { pitch: 0.55, rate: 0.9 }
    },
    {
      id: 'alphawolf', sort: 5, faction: 'wolf', order: 50, max: 1, action: 'alphawolf', group: true,
      name: { zh: '狼人首领', en: 'Alpha Wolf' },
      desc: { zh: '在夜晚将一个玩家的身份牌换成额外的一张狼人牌。若配置时使用狼人首领，额外准备一张狼人牌面朝下放在桌面中央。', en: 'At night, swap one player card with an extra Werewolf card. When the Alpha Wolf is in play, add one extra face-down Werewolf card to the center.' },
      hint: { zh: '与狼同醒；随后单独睁眼，把额外狼牌换给一名玩家。', en: 'Wakes with the pack, then swaps the extra Wolf card into one player.' },
      quote: { zh: '接受狼群的诅咒吧。', en: 'Accept the curse of the pack.' },
      voice: { pitch: 0.58, rate: 0.88 }
    },
    {
      id: 'hunter', sort: 6, faction: 'good', order: 0, max: 1, action: null,
      name: { zh: '猎人', en: 'Hunter' },
      desc: { zh: '若你被投票出局，你可以立刻选择一个玩家和你一起死亡。', en: 'If you are voted out, you may immediately choose one player to die with you.' },
      hint: { zh: '无夜间行动。被投出时选择一名玩家陪葬。', en: 'No night action. When voted out, take one player with you.' },
      quote: { zh: '有胆子就来', en: 'Come and get me.' },
      voice: { pitch: 0.74, rate: 1.04 }
    },
    {
      id: 'witch', sort: 7, faction: 'good', order: 130, max: 1, action: 'witch',
      name: { zh: '女巫', en: 'Witch' },
      desc: { zh: '查看中场 3 个身份中的一个，然后将该身份与一个其他玩家的身份互换。', en: 'Look at one of the three center cards, then swap that card with another player card.' },
      hint: { zh: '先点一张中心牌查看，再点一名其他玩家完成互换。', en: 'Reveal one center card, then pick another player to swap it with.' },
      quote: { zh: '咕噜咕噜……', en: 'Bubble, bubble…' },
      voice: { pitch: 1.35, rate: 1.02 }
    },
    {
      id: 'robber', sort: 8, faction: 'good', order: 120, max: 1, action: 'robber',
      name: { zh: '强盗', en: 'Robber' },
      desc: { zh: '在夜晚将你的身份与一名其他玩家进行交换，并且查看你的新身份。', en: 'At night, swap your card with another player and look at your new card.' },
      hint: { zh: '点一名玩家交换，随后查看换到的新身份。', en: 'Pick a player, swap, then look at the card you took.' },
      quote: { zh: '拿来吧你！哈哈', en: 'Gimme that! Ha!' },
      voice: { pitch: 0.94, rate: 1.22 }
    },
    {
      id: 'mysticwolf', sort: 9, faction: 'wolf', order: 60, max: 1, action: 'mysticwolf', group: true,
      name: { zh: '神秘狼人', en: 'Mystic Wolf' },
      desc: { zh: '在夜晚查看一个玩家的身份。', en: 'At night, look at one player card.' },
      hint: { zh: '与狼同醒；随后单独睁眼，查看一名玩家的牌。', en: 'Wakes with the pack, then looks at one player card.' },
      quote: { zh: '嗅嗅嗅——嗯——', en: 'Sniff, sniff, sniff — mmm…' },
      voice: { pitch: 0.7, rate: 0.9 }
    },
    {
      id: 'insomniac', sort: 10, faction: 'good', order: 170, max: 1, action: 'insomniac',
      name: { zh: '失眠者', en: 'Insomniac' },
      desc: { zh: '在夜晚查验自己的身份，以确认身份是否变动。', en: 'At night, check your own card to see whether it changed.' },
      hint: { zh: '最后睁眼，查看自己当前的身份牌。', en: 'Wake last and look at the card you now hold.' },
      quote: { zh: '唉……又睡不着。', en: 'Sigh… awake again.' },
      voice: { pitch: 0.8, rate: 0.8 }
    },
    {
      id: 'cursed', sort: 11, faction: 'good', order: 0, max: 1, action: null,
      name: { zh: '受诅咒者', en: 'Cursed' },
      desc: { zh: '如果投票时有狼人投票给你，则你变成狼人。', en: 'If any Werewolf votes for you during the vote, you become a Werewolf.' },
      hint: { zh: '无夜间行动。若有狼投你，结算时你归狼队。', en: 'No night action. If a Wolf votes for you, you join the Wolves.' },
      quote: { zh: '别看我……', en: "Don't look at me…" },
      voice: { pitch: 1.18, rate: 0.96 }
    },
    {
      id: 'dreamwolf', sort: 12, faction: 'wolf', order: 30, max: 1, action: null,
      name: { zh: '睡狼', en: 'Dream Wolf' },
      desc: { zh: '在夜晚狼人醒来时，你只是举手示意，但是不醒来。', en: 'When the Werewolves wake, you only raise your thumb — you do not wake.' },
      hint: { zh: '不睁眼。听到狼人回合时闭眼伸出拇指即可。', en: 'Do not wake. At the Wolf turn, keep your eyes closed and raise your thumb.' },
      quote: { zh: '别吵。', en: 'Quiet.' },
      voice: { pitch: 0.78, rate: 0.76 }
    },
    {
      id: 'prince', sort: 13, faction: 'good', order: 0, max: 1, action: null,
      name: { zh: '王子', en: 'Prince' },
      desc: { zh: '你不会被投票出局。', en: 'You cannot be voted out.' },
      hint: { zh: '无夜间行动。白天即使票数最高也不会出局。', en: 'No night action. Even with the most votes, you are not eliminated.' },
      quote: { zh: '哼——王冠不会掉。', en: 'Hmph— the crown stays on.' },
      voice: { pitch: 0.92, rate: 1.0 }
    },
    {
      id: 'pi', sort: 14, faction: 'good', order: 110, max: 1, action: 'pi',
      name: { zh: '研究员', en: 'Researcher' },
      desc: { zh: '在夜晚依次查看两名玩家的身份，如果查看到狼人，则你立刻变为狼人。', en: 'At night, look at up to two players cards. If you see a Werewolf, you immediately become a Werewolf.' },
      hint: { zh: '依次查两名玩家；一旦查到狼，立刻归狼队并停止查看。', en: 'Peek two players in turn; on a Wolf, you join the Wolves and stop.' },
      quote: { zh: '样本一，样本二……', en: 'Sample one, sample two…' },
      voice: { pitch: 0.9, rate: 1.0 }
    },
    {
      id: 'tanner', sort: 15, faction: 'none', order: 0, max: 1, action: null,
      name: { zh: '厌世者', en: 'Tanner' },
      desc: { zh: '若你在白天是唯一被投票出局的，单独获得游戏的胜利。', en: 'If you are the only player voted out, you win the game alone.' },
      hint: { zh: '无夜间行动。想办法成为唯一被投出的人。', en: 'No night action. Become the single player voted out.' },
      quote: { zh: '有本事投我！', en: 'Go on, vote me out!' },
      voice: { pitch: 1.2, rate: 0.94 }
    },
    {
      id: 'seer', sort: 16, faction: 'good', order: 90, max: 1, action: 'seer',
      name: { zh: '预言家', en: 'Seer' },
      desc: { zh: '在夜晚查验一位玩家的身份，或者中场 3 个身份中的 2 个。', en: 'At night, look at one player card, or at two of the three center cards.' },
      hint: { zh: '二选一：看一名玩家，或看两张中心牌。', en: 'Either peek one player, or two center cards.' },
      quote: { zh: '请告诉我……', en: 'Please, tell me…' },
      voice: { pitch: 1.16, rate: 0.88 }
    },
    {
      id: 'minion', sort: 17, faction: 'bad', order: 70, max: 1, action: 'minion', group: true,
      name: { zh: '爪牙', en: 'Minion' },
      desc: { zh: '在夜晚知道狼人是谁，但不与狼人见面。有狼人在场时，爪牙出局算狼人胜利。', en: 'At night, learn who the Wolves are without meeting them. While a Wolf is in play, the Minion dying counts as a Wolf win.' },
      hint: { zh: '睁眼看狼人伸出的拇指，记住座位号。', en: 'Wake, watch the Wolves raise their thumbs, memorize their seats.' },
      quote: { zh: '老大要杀谁？', en: 'Boss, who do we kill?' },
      voice: { pitch: 1.34, rate: 1.1 }
    },
    {
      id: 'apprentice', sort: 18, faction: 'good', order: 100, max: 1, action: 'apprentice',
      name: { zh: '见习预言家', en: 'Apprentice Seer' },
      desc: { zh: '在夜晚查看中场 3 个身份中的 1 个。', en: 'At night, look at one of the three center cards.' },
      hint: { zh: '点一张中心牌查看。', en: 'Reveal one center card.' },
      quote: { zh: '偷偷看一眼。', en: 'Just a little peek.' },
      voice: { pitch: 1.35, rate: 1.1 }
    },
    {
      id: 'idiot', sort: 19, faction: 'good', order: 140, max: 1, action: 'idiot',
      name: { zh: '傻瓜', en: 'Village Idiot' },
      desc: { zh: '在夜晚将除你以外的所有玩家的身份均向左或向右传递一个位置。', en: 'At night, shift every other player card one seat to the left or right.' },
      hint: { zh: '选择左移或右移，其他人的牌整体错一位。', en: 'Choose left or right; everyone else cards shift one seat.' },
      quote: { zh: '哎呀……全乱套了', en: "Oh no… everything's a mess!" },
      voice: { pitch: 1.45, rate: 1.2 }
    },
    {
      id: 'mason', sort: 20, faction: 'good', order: 80, max: 2, action: 'masons', group: true,
      name: { zh: '守夜人', en: 'Mason' },
      desc: { zh: '在夜晚确认另一位守夜人队友。', en: 'At night, confirm the other Mason.' },
      hint: { zh: '睁眼与另一位守夜人相认，互为铁证。', en: 'Wake and confirm the other Mason — a solid alibi pair.' },
      quote: { zh: '兄弟，今夜一起守灯。', en: 'Brother, we hold the light.' },
      voice: { pitch: 0.86, rate: 0.98 }
    },
    {
      id: 'doppelganger', sort: 21, faction: 'none', order: 20, max: 1, action: 'doppel',
      name: { zh: '变形幽灵', en: 'Doppelganger' },
      desc: { zh: '在夜晚查看一名其他玩家的身份，然后变成该角色。如果看到不是狼人、爪牙或守夜人，则立即执行新角色技能。', en: 'At night, look at one other player card and become that role. If it is not a Werewolf, Minion or Mason, use the new role skill immediately.' },
      hint: { zh: '复制一名玩家；不是狼/爪牙/守夜人时当场用新技能。', en: 'Copy a player; unless it is Wolf, Minion or Mason, act at once.' },
      quote: { zh: '声音被吸走了……', en: 'Your voice… is mine now.' },
      voice: { pitch: 0.7, rate: 0.86 }
    },
    {
      id: 'sentinel', sort: 22, faction: 'good', order: 10, max: 1, action: 'sentinel',
      name: { zh: '哨兵', en: 'Sentinel' },
      desc: { zh: '在夜晚保护一位玩家，将“哨兵盾牌”放在该玩家的身份牌上，该玩家的身份牌不会被移动或查看。', en: 'At night, protect one player: place the shield token on their card. That card cannot be moved or looked at.' },
      hint: { zh: '选一名玩家放盾，整夜不可被换、不可被查看。', en: 'Shield one player: no swaps and no peeks on that card all night.' },
      quote: { zh: '站住，此牌已锁。', en: 'Halt. That card is locked.' },
      voice: { pitch: 0.84, rate: 1.1 }
    }
  ];

  const FACTIONS = {
    wolf: { zh: '狼人阵营', en: 'Werewolves', short: { zh: '狼', en: 'W' } },
    bad: { zh: '爪牙', en: 'Minion', short: { zh: '坏', en: 'M' } },
    good: { zh: '好人阵营', en: 'Village', short: { zh: '好', en: 'V' } },
    none: { zh: '无阵营', en: 'No Team', short: { zh: '无', en: 'N' } }
  };

  const WOLF_ROLES = ['werewolf', 'alphawolf', 'mysticwolf', 'dreamwolf'];

  const SVG_PATHS = {
    villager: '<path d="M12 34L32 14 52 34M18 30V50H46V30"/><rect x="28" y="38" width="8" height="12"/>',
    troublemaker: '<path d="M12 27L26 13 32 24 38 13 52 27"/><circle cx="12" cy="29" r="3.4"/><circle cx="52" cy="29" r="3.4"/><path d="M20 41Q32 51 44 41"/><circle cx="25" cy="34" r="2" fill="currentColor"/><circle cx="39" cy="34" r="2" fill="currentColor"/>',
    drunk: '<path d="M24 12H40L38 23 44 30V48Q44 52 38 52H26Q20 52 20 48V30L26 23Z"/><path d="M20 37Q32 43 44 37"/><path d="M28 6L36 10"/>',
    werewolf: '<path d="M13 14L26 25 32 21 38 25 51 14 46 41 39 48 32 58 25 48 18 41Z"/><path d="M23 32L29 36M41 32L35 36M29 43L32 47 35 43M32 47V51"/>',
    alphawolf: '<path d="M13 15L26 26 32 22 38 26 51 15 46 42 39 49 32 58 25 49 18 42Z"/><path d="M22 30L28 34M42 30L36 34"/><path d="M24 12L32 4 40 12M32 4V10"/>',
    hunter: '<circle cx="32" cy="32" r="17"/><circle cx="32" cy="32" r="7.5"/><path d="M32 6V56M6 32H58"/>',
    witch: '<path d="M12 42H52L38 34 32 12 26 34ZM20 48Q32 54 44 48"/><circle cx="32" cy="24" r="2" fill="currentColor"/>',
    robber: '<rect x="12" y="22" width="40" height="15" rx="7"/><circle cx="24" cy="29.5" r="3" fill="currentColor"/><circle cx="40" cy="29.5" r="3" fill="currentColor"/><path d="M18 44Q32 37 46 44M46 44L54 52M46 44L38 52"/>',
    mysticwolf: '<path d="M16 46L20 18 32 12 44 18 48 46Z"/><circle cx="32" cy="31" r="7"/><circle cx="32" cy="31" r="2.5" fill="currentColor"/><path d="M18 14L14 8M46 14L50 8"/>',
    insomniac: '<path d="M39 12A18 18 0 1 0 50 41A14 14 0 1 1 39 12Z"/><path d="M44 18H52L44 27H52"/>',
    cursed: '<circle cx="32" cy="26" r="12"/><path d="M24 30L28 34 32 30 36 34 40 30"/><path d="M32 38V50M22 46L32 56 42 46"/><path d="M18 12L24 18M46 12L40 18"/>',
    dreamwolf: '<path d="M16 44Q32 16 48 44Z"/><path d="M22 33Q26 37 30 33M34 33Q38 37 42 33"/><path d="M40 12H50L40 21H50"/>',
    prince: '<path d="M12 42L18 20 26 31 32 15 38 31 46 20 52 42Z"/><path d="M14 48H50"/><circle cx="32" cy="35" r="2" fill="currentColor"/>',
    pi: '<circle cx="28" cy="28" r="13"/><path d="M38 38L52 52M23 28H33M28 23V33"/>',
    tanner: '<path d="M20 14H44V25L36 33V50H28V33L20 25Z"/><path d="M14 46L50 18"/>',
    seer: '<path d="M8 32Q32 10 56 32Q32 54 8 32Z"/><circle cx="32" cy="32" r="9"/><circle cx="32" cy="32" r="3" fill="currentColor"/><path d="M32 6V12M32 52V58"/>',
    minion: '<path d="M18 46Q32 10 46 46Z"/><path d="M22 22L14 12M42 22L50 12M26 32L30 34M38 32L34 34M26 40Q32 45 38 40"/>',
    apprentice: '<circle cx="32" cy="30" r="14"/><path d="M22 48H42L38 42H26ZM27 26Q32 20 37 26"/>',
    idiot: '<path d="M16 32A16 16 0 1 1 48 32M44 26L48 32 54 28M48 36A16 16 0 1 1 16 36M20 42L16 36 10 40"/>',
    mason: '<rect x="28" y="14" width="8" height="36" rx="2"/><rect x="16" y="14" width="32" height="11" rx="3"/><path d="M16 48H48"/>',
    doppelganger: '<circle cx="23" cy="29" r="11"/><circle cx="41" cy="35" r="11"/><circle cx="20" cy="27" r="2" fill="currentColor"/><circle cx="44" cy="33" r="2" fill="currentColor"/>',
    sentinel: '<path d="M32 10L50 18V32C50 44 42 52 32 56C22 52 14 44 14 32V18ZM32 18V48M22 30H42"/>',
    moon: '<path d="M38 10A21 21 0 1 0 52 43A15.5 15.5 0 1 1 38 10Z"/>',
    sun: '<circle cx="32" cy="32" r="10"/><path d="M32 8V16M32 48V56M8 32H16M48 32H56M15 15L21 21M43 43L49 49M49 15L43 21M21 43L15 49"/>'
  };

  function getRoleSvg(id, color, size) {
    const c = color || '#241708';
    const s = size || 40;
    const path = SVG_PATHS[id] || SVG_PATHS.moon;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s +
      '" viewBox="0 0 64 64" fill="none" stroke="' + c + '" stroke-width="3" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  }

  const ROLE_MAP = {};
  ROLES.forEach(function (r) { ROLE_MAP[r.id] = r; });

  /* 官方「身份牌标准配置」原表；总牌数 = 人数 + 3 */
  const PRESETS = [
    { id: 'p3', key: 'preset_p3', players: 3, counts: { villager: 1, werewolf: 1, seer: 1, robber: 1, troublemaker: 1, tanner: 1 } },
    { id: 'p4', key: 'preset_p4', players: 4, counts: { villager: 2, werewolf: 1, seer: 1, robber: 1, troublemaker: 1, tanner: 1 } },
    { id: 'p5', key: 'preset_p5', players: 5, counts: { villager: 2, werewolf: 2, seer: 1, robber: 1, troublemaker: 1, insomniac: 1 } },
    { id: 'p6', key: 'preset_p6', players: 6, counts: { villager: 3, werewolf: 2, seer: 1, robber: 1, troublemaker: 1, insomniac: 1 } },
    { id: 'p7', key: 'preset_p7', players: 7, counts: { villager: 2, werewolf: 2, seer: 1, robber: 1, troublemaker: 1, minion: 1, mason: 2 } },
    { id: 'p8', key: 'preset_p8', players: 8, counts: { villager: 3, werewolf: 2, seer: 1, robber: 1, troublemaker: 1, minion: 1, mason: 2 } },
    { id: 'p9', key: 'preset_p9', players: 9, counts: { villager: 3, werewolf: 2, seer: 1, robber: 1, troublemaker: 1, insomniac: 1, minion: 1, mason: 2 } },
    { id: 'p10', key: 'preset_p10', players: 10, counts: { villager: 3, werewolf: 2, seer: 1, robber: 1, troublemaker: 1, insomniac: 1, minion: 1, mason: 2, drunk: 1 } }
  ];

  /* 内置播报音色包：voice/<id>/<md5>.mp3 + voice/<id>.json 清单 */
  const VOICE_PACKS = [
    { id: '05-yunyang', name: { zh: '云扬 · 广播播音', en: 'Yunyang · Announcer' }, note: { zh: '字正腔圆，默认音色', en: 'Broadcast tone, default' } },
    { id: '01-xiaoxiao', name: { zh: '晓晓 · 温暖女声', en: 'Xiaoxiao · Warm female' }, note: { zh: '清晰偏暖，适合大多数局', en: 'Clear and warm' } },
    { id: '02-xiaoyi', name: { zh: '晓伊 · 活泼少女', en: 'Xiaoyi · Lively girl' }, note: { zh: '年轻俏皮，节奏轻快', en: 'Young and brisk' } },
    { id: '03-yunxi', name: { zh: '云希 · 阳光青年', en: 'Yunxi · Sunny young man' }, note: { zh: '温和旁白，不压人', en: 'Gentle narration' } },
    { id: '04-yunjian', name: { zh: '云健 · 沉稳壮年', en: 'Yunjian · Deep male' }, note: { zh: '低沉稳重，仪式感强', en: 'Deep and solemn' } },
    { id: '06-xiaobei', name: { zh: '晓北 · 东北大姨', en: 'Xiaobei · NE accent' }, note: { zh: '辽宁口音，接地气', en: 'Northeastern accent' } },
    { id: '07-xiaoni', name: { zh: '晓妮 · 陕西姑娘', en: 'Xiaoni · Shaanxi accent' }, note: { zh: '陕西口音，明亮跳脱', en: 'Shaanxi accent' } },
    { id: '08-wanlung', name: { zh: '云龙 · 粤语男声', en: 'Wanlung · Cantonese male' }, note: { zh: '粤语腔，港味十足', en: 'Cantonese male' } },
    { id: '09-hiugaai', name: { zh: '晓佳 · 粤语女声', en: 'Hiugaai · Cantonese female' }, note: { zh: '粤语腔，亲和明亮', en: 'Cantonese female' } },
    { id: '10-yunjhe', name: { zh: '云哲 · 台湾男声', en: 'Yunjhe · Taiwan male' }, note: { zh: '台湾腔，柔和随性', en: 'Taiwan male' } },
    { id: '11-xiaoyu', name: { zh: '晓雨 · 台湾女声', en: 'Xiaoyu · Taiwan female' }, note: { zh: '台湾腔，嗲而冲', en: 'Taiwan female' } },
    { id: '12-elder-f', name: { zh: '年长女声', en: 'Elder female' }, note: { zh: '放慢降调，沧桑', en: 'Slow elder female' } },
    { id: '13-elder-m', name: { zh: '年长老者', en: 'Elder male' }, note: { zh: '更低更慢，长老腔', en: 'Deep elder male' } },
    { id: '14-kid', name: { zh: '小童音', en: 'Child voice' }, note: { zh: '奶气清亮，反差好笑', en: 'Child voice' } },
    { id: '15-zombie', name: { zh: '丧尸', en: 'Zombie' }, note: { zh: '低吼拖尾，极慢', en: 'Zombie growl' } },
    { id: '16-shinchan', name: { zh: '幼稚园大班', en: 'Kindergarten kid' }, note: { zh: '鼻音重，拖着尾音', en: 'Nasal kid voice' } }
  ];
  const DEFAULT_VOICE = '05-yunyang';

  const T = {
    zh: {
      app_name: '壹夜狼', app_sub: '拜甘教 · 月蚀议会', brand_tag: '一夜 · 一局 · 一谎言',
      mute_on: '屏蔽白噪音',
      narr_exit_confirm: '放弃本剧并回到配板？',
      night_exit_confirm: '结束本局并返回配板？',
      dlg_kicker: '月蚀议会 · 确认',
      dlg_ok: '确定',
      dlg_cancel: '取消',
      mute_off: '恢复白噪音',
      amb_scene: '白噪音场景',
      amb_scene_hint: '真实录音，首尾相接无限循环；默认会议室。',
      role_skill: '角色技能',
      role_night: '夜间行动',
      role_max_label: '张数上限',
      role_faction_label: '阵营',
      role_tap_hint: '点角色名或图标看完整说明',
      voice_pack: '播报音色',
      voice_pack_hint: '16 种内置音色，选中后整局用这一条；首次会下载约 3MB。',
      voice_pack_loading: '音色下载中 {0}%',
      voice_pack_ready: '音色就绪 · 离线可用',
      voice_pack_preview: '试听',
      voice_pack_preview_ok: '正在试听 · {0}',
      voice_reset: '用默认',
      role_close: '关闭',
      ver_title: '选择玩法',
      ver_sub: '每次打开都重新选一次，不记住上次。两项都选定才能进入。',
      ver_step1: '玩法',
      ver_step2: '版本',
      ver_narr_tag: '有卡牌',
      ver_full_tag: '无卡牌',
      ver_go: '进入',
      ver_go_hint: '请先选一项',
      adv_restart: '放弃本剧 / 重开',
      adv_restart_confirm: '结束当前这局并回到配板？',

      mode_title: '选择模式',
      mode_sub: '每次打开都要先选一次，不会记住上次选择。',
      mode_narr_name: '播报版',
      mode_narr_tag: '有实体牌',
      mode_narr_desc: '按人数配好板子，网页只负责念夜、给音效、控节奏。不发牌、不换牌、不计票。',
      mode_narr_cta: '进入播报版',
      mode_full_name: '完整版',
      mode_full_tag: '无实体牌',
      mode_full_desc: '网页发牌、私密换牌、逐人投票、自动结算。适合只有一部手机的一桌人。',
      mode_full_cta: '进入全流程版',
      mode_current: '当前模式',
      mode_switch: '切换模式',
      mode_required: '请先选择一种模式',
      narr_begin: '开始播报',
      narr_setup_hint: '实体牌模式：网页只播报，不参与发牌与判定。',
      narr_pace: '每幕停留',
      narr_pace_hint: '角色睁眼后留给玩家操作的时间，到点自动念下一幕。',
      narr_pause: '暂停',
      narr_resume: '继续',
      narr_prev: '上一幕',
      narr_next: '下一幕',
      narr_end: '结束播报',
      narr_ready: '准备开始',
      narr_step_label: '第 {0} / {1} 幕',
      narr_countdown: '{0} 秒后进入下一幕',
      narr_end_title: '播报结束',
      narr_end_sub: '天黑到天亮已经念完。接下来由主持人主持发言与投票。',
      narr_end_flow: '官方白天流程：随机一名玩家开始，顺时针依次发言 2 轮；自由讨论 1 分钟；同时投票，得票最多或同为最多的人出局。',
      narr_end_replay: '重新播报',
      narr_end_config: '换个配置',
      narr_end_mode: '返回模式选择',
      narr_summary: '{0} 人 · {1} 张身份牌',
      narr_speaking: '正在播报',
      narr_paused: '已暂停',
      narr_host_tip: '主持人照着屏幕念，玩家用实体牌行动。',
      mode_foot: '官方 28 张牌 · 22 种身份 · 17 幕夜序',
      setup_sub_narr: '实体牌已经在手：选好人数与身份，网页按官方 17 幕依次念夜。',

      preset_p3: '3 人 · 官方标准', preset_p4: '4 人 · 官方标准', preset_p5: '5 人 · 官方标准', preset_p6: '6 人 · 官方标准',
      preset_p7: '7 人 · 官方标准', preset_p8: '8 人 · 官方标准', preset_p9: '9 人 · 官方标准', preset_p10: '10 人 · 官方标准',
      night_intro_title: '天黑请闭眼', btn_vote_start: '开始投票',
      nav_setup: '配板', nav_cards: '角色卡', nav_rules: '规则',
      setup_title: '今夜，谁在说谎', setup_sub: '只有一夜，一个白天。发牌、闭眼、换牌、天亮对质。',
      players_label: '玩家人数', players_unit: '人', players_hint: '含你自己。官方标准配置覆盖 3–10 人。',
      preset_label: '身份牌配置', preset_custom: '自定义',
      deck_label: '牌堆校验', deck_need: '还需 {0} 张', deck_over: '超出 {0} 张', deck_ok: '刚好 {0} 张 · 可以开局',
      deck_rule: '身份牌 = 人数 + 3；多出的 3 张暗置桌面中央',
      role_list_label: '角色组合', role_list_hint: '按官方张数上限增减，超上限自动停。',
      btn_deal: '发牌 · 天黑', btn_deal_locked: '牌堆未配平', btn_reset_deck: '恢复官方配置', btn_clear_deck: '清空',
      adv_title: '进阶设置', adv_voice: '语音播报', adv_voice_hint: '关闭后仅剩字幕与氛围音。',
      adv_rate: '语速', adv_wait: '行动缓冲', adv_wait_hint: '行动结束后留出的缓冲，便于闭眼与传机。',
      adv_lone: '独狼可看底牌', adv_amb: '环境音强度', adv_vol_voice: '人声', adv_vol_sfx: '音效', adv_vol_amb: '白噪音',
      adv_show_deck: '开局显示我的身份牌', adv_show_deck_hint: '官方规则：发牌后各自确认身份，再暗置。',
      sec_warn: '本局含无阵营或特殊结算角色（厌世者 / 变形幽灵 / 王子 / 受诅咒者），胜负按官方三种情况判定。',
      alpha_note: '本局含狼人首领：桌面中央会额外放 1 张狼人牌。',
      faction_wolf: '狼人阵营', faction_good: '好人阵营', faction_bad: '爪牙', faction_none: '无阵营',
      max_tag: '上限 {0} 张',

      handoff_to: '请把设备交给', handoff_player: '{0} 号玩家', handoff_others: '其他人请闭眼，或转过头去。',
      handoff_hold: '按住不放 · 确认身份', handoff_hold_short: '按住查看', handoff_release: '松手即隐藏',
      handoff_done: '我看完了 · 继续', handoff_sub_card: '确认这是你的身份牌', handoff_sub_act: '确认身份后开始行动',
      handoff_sub_group: '这几位一起确认，然后行动', handoff_sub_vote: '投完把设备交给下一位',

      night_step: '第 {0} / {1} 幕', night_skip: '跳过', night_pause: '暂停', night_resume: '继续',
      night_replay: '重播', night_end: '结束本局', night_tap_start: '轻触开始播报',
      night_you_are: '你的身份', night_your_team: '你的阵营', night_alone: '场上没有其他同伴。',
      night_partners: '你的同伴', night_no_wolf: '本局没有狼人现身。', night_center: '中心牌',
      night_center_pick: '选择中心牌', night_pick_player: '选择一名玩家', night_pick_two: '选择两名玩家',
      night_pick_other: '不能选择自己。', night_pick_shielded: '该玩家的牌被哨兵盾牌锁住，不能选择。',
      night_seer_mode_player: '看一名玩家', night_seer_mode_center: '看两张中心牌', night_confirm: '确认行动',
      night_swapped: '交换完成', night_swapped_note: '不要声张，闭眼等下一幕。', night_new_card: '你换到的新身份',
      night_copied: '你变成了 {0}', night_copied_note: '按规则：看到狼人、爪牙或守夜人时，等到对应回合再一起行动。',
      night_no_actor: '本幕无人持牌，自动跳过。', night_action_ready: '轮到你行动', night_action_done: '已完成 · 闭眼',
      night_subtitle_off: '语音未开启，按字幕提示操作。', night_skip_action: '不行动，直接过', night_press: '轻触继续',
      night_shield_done: '{0} 号的牌已锁定，整夜不可移动或查看。', night_shield_note: '哨兵盾牌已生效。',
      night_thumbs: '狼人请闭眼并伸出拇指，让爪牙认出你们。', night_dream_thumb: '睡狼请保持闭眼，伸出拇指示意，不要醒来。',
      night_idiot_dir: '选择传递方向', night_left: '全体左移', night_right: '全体右移',
      night_pi_step1: '查看第一位玩家', night_pi_step2: '查看第二位玩家（可跳过）',
      night_pi_turned: '你看到了狼人，立刻变成狼人，停止查看。', night_witch_swap: '把这张中心牌换给一名其他玩家',
      night_extra_wolf: '额外狼牌',

      day_title: '天亮了', day_sub: '所有人睁眼。不得确认自己的身份牌，为当前身份而战。',
      day_discuss: '发言阶段', day_start: '开始计时', day_pause: '暂停', day_reset: '重置', day_vote: '进入投票',
      day_timer_hint: '时间到会自动进入下一阶段。', day_dawn_line: '天亮了，请所有人睁眼。',
      day_first_speaker: '随机首发言：{0} 号', day_round: '第 {0} / 2 轮', day_speaking: '{0} 号发言',
      day_next: '下一位', day_end_speech: '结束发言', day_free_title: '自由讨论',
      day_free_hint: '两轮发言结束，自由讨论 1 分钟，然后投票。',
      day_speech_hint: '从首发言玩家开始，顺时针依次发言 2 轮。', day_begin: '开始白天',

      vote_title: '投票', vote_sub: '依次私密投票，可以弃票，也可以投自己。',
      vote_progress: '已投 {0} / {1}', vote_handoff: '{0} 号 · 你的票',
      vote_pick: '投给谁？（得票最多或同为最多的人出局）', vote_abstain: '弃票', vote_confirm: '确认投票',
      vote_done: '投票完成', vote_tally: '票数', vote_out: '出局', vote_none_out: '无人出局',
      vote_tie: '同为最多，一并出局', vote_hunter: '猎人', vote_hunter_line: '{0} 号是猎人，带走了 {1} 号。',
      vote_hunter_none: '猎人没有指定目标。', vote_hunter_pick: '选择一名玩家与你同死',
      vote_prince: '{0} 号是王子，不会被投票出局。',

      result_title: '结算', result_good: '好人阵营胜利', result_wolf: '狼人阵营胜利', result_tanner: '厌世者独赢',
      result_fail: '全员失败', result_none: '无人出局',
      result_sub_good: '至少一名除爪牙外的狼人阵营被投出。', result_sub_wolf: '没有狼人阵营被投出，或只投出了爪牙。',
      result_sub_tanner: '厌世者是唯一被投出的人。', result_sub_fail: '所有人平票或全部弃票，本局无人获胜。',
      result_sub_none: '无人出局，按官方情况判定。',
      result_dead: '出局', result_alive: '存活', result_initial: '初始', result_final: '最终',
      result_votes: '{0} 票', result_log: '夜晚日志', result_no_log: '本局没有发生任何交换。',
      result_again: '同配置再来一局', result_back: '回到配板', result_reveal: '揭晓全部身份',
      result_win_team: '胜利阵营', result_share: '截图分享这局',
      log_swap: '{0} 号与 {1} 号交换了身份。', log_swap_center: '{0} 号与中心第 {1} 张交换了身份。',
      log_swap_wolf: '{0} 号的身份被换成额外的狼人牌。', log_peek: '{0} 号查看了 {1} 号（{2}）。',
      log_peek_center: '{0} 号查看了中心第 {1} 张（{2}）。', log_copy: '{0} 号变成了 {1}（{2}）。',
      log_shield: '{0} 号给 {1} 号放了哨兵盾牌。', log_rotate: '{0} 号让其余所有人的身份向{1}移了一位。',
      log_pi: '{0} 号是研究员，看到了狼，已变成狼人。', log_curse: '{0} 号被狼人投票，变成了狼人。', log_none: '无行动',

      cards_title: '角色卡', cards_sub: '官方 22 种身份 · 可打印 · 一页 A4 收全部',
      cards_mode_current: '当前配置', cards_mode_all: '全部角色',
      cards_dl_page: '下载 A4 图', cards_print: '打印', cards_dl_card: '存单卡',
      cards_count: '本页 {0} 张', cards_fit_ok: '已收进单页 A4', cards_fit_small: '张数较多，字号已自动压缩',
      cards_hint_label: '行动提示', cards_empty: '先配一组角色，再来看卡。', cards_exporting: '正在绘制 300 DPI…',
      cards_saved: '已保存到下载目录', cards_print_blocked: '弹窗被拦截，请长按图片保存后自行打印。',

      btn_close: '关闭', btn_back: '返回', lang_btn: 'EN', sound_on: '声音开', sound_off: '静音',
      toast_deck_bad: '身份牌总数需等于 人数 + 3', toast_no_wolf: '至少需要一张狼人牌',
      toast_saved: '已保存', toast_install: '已加入桌面', toast_reset: '已恢复官方配置',
      toast_voice_off: '语音已关闭', toast_voice_on: '语音已开启', toast_prince: '王子不会被投票出局',
      rules_title: '规则速查', rules_body: '',
      install_title: '装到桌面，像 App 一样用', install_ios: 'Safari → 分享 → 添加到主屏幕',
      install_android: 'Chrome → 菜单 → 安装应用', install_btn: '知道了',
      ios_audio_hint: 'iPhone 请关闭静音开关，并把音量调高。',
      stat_players: '{0} 人', stat_cards: '{0} 张牌', stat_center: '3 张中央', unknown: '未知'
    },

    en: {
      app_name: 'One Night', app_sub: 'Baigan Jiao · Eclipse Council', brand_tag: 'One night. One lie.',
      mute_on: 'Mute ambience',
      narr_exit_confirm: 'Abandon this run and go back to setup?',
      night_exit_confirm: 'End this round and go back to setup?',
      dlg_kicker: 'Eclipse Council · Confirm',
      dlg_ok: 'Confirm',
      dlg_cancel: 'Cancel',
      mute_off: 'Restore ambience',
      amb_scene: 'Ambience scene',
      amb_scene_hint: 'Real recordings, seamless loop. Default: meeting room.',
      role_skill: 'Role power',
      role_night: 'Night action',
      role_max_label: 'Card limit',
      role_faction_label: 'Camp',
      role_tap_hint: 'Tap a name or icon for the full text',
      voice_pack: 'Narrator voice',
      voice_pack_hint: '16 built-in voices. Downloads about 3MB on first use.',
      voice_pack_loading: 'Downloading voice {0}%',
      voice_pack_ready: 'Voice ready · offline',
      voice_pack_preview: 'Preview',
      voice_pack_preview_ok: 'Now hearing · {0}',
      voice_reset: 'Use default',
      role_close: 'Close',
      ver_title: 'Choose gameplay',
      ver_sub: 'Choose again every visit — nothing is remembered. Both picks are required.',
      ver_step1: 'Gameplay',
      ver_step2: 'Edition',
      ver_narr_tag: 'with cards',
      ver_full_tag: 'no cards',
      ver_go: 'Enter',
      ver_go_hint: 'Pick one first',
      adv_restart: 'Abandon / restart',
      adv_restart_confirm: 'End this game and return to setup?',

      mode_title: 'Choose a mode',
      mode_sub: 'You must pick one on every visit. The choice is never remembered.',
      mode_narr_name: 'Narration',
      mode_narr_tag: 'with physical cards',
      mode_narr_desc: 'Set the board for your player count. The page only narrates the night, plays cues and keeps the pace. No dealing, no swaps, no tally.',
      mode_narr_cta: 'Enter narration',
      mode_full_name: 'Full flow',
      mode_full_tag: 'no physical cards',
      mode_full_desc: 'The page deals, handles secret swaps, collects votes and resolves the round. For a table with only one phone.',
      mode_full_cta: 'Enter full flow',
      mode_current: 'Current mode',
      mode_switch: 'Switch mode',
      mode_required: 'Pick a mode first',
      narr_begin: 'Start narration',
      narr_setup_hint: 'Physical-card mode: the page only narrates, never deals or judges.',
      narr_pace: 'Hold per act',
      narr_pace_hint: 'Time allowed after each role wakes; then the next act starts automatically.',
      narr_pause: 'Pause',
      narr_resume: 'Resume',
      narr_prev: 'Previous',
      narr_next: 'Next',
      narr_end: 'End narration',
      narr_ready: 'Ready',
      narr_step_label: 'Act {0} / {1}',
      narr_countdown: 'Next act in {0}s',
      narr_end_title: 'Narration complete',
      narr_end_sub: 'Night to dawn has been read. The host now runs speeches and the vote.',
      narr_end_flow: 'Official day: a random player starts, two clockwise rounds of speeches, one minute of free discussion, then a simultaneous vote. The most votes — or a tie for most — are out.',
      narr_end_replay: 'Narrate again',
      narr_end_config: 'Change setup',
      narr_end_mode: 'Back to mode select',
      narr_summary: '{0} players · {1} cards',
      narr_speaking: 'Narrating',
      narr_paused: 'Paused',
      narr_host_tip: 'The host reads the screen; players act with their own cards.',
      mode_foot: 'Official 28 cards · 22 roles · 17 acts',
      setup_sub_narr: 'Cards are already on the table: set the headcount and roles, and the page reads the 17 acts in order.',

      preset_p3: '3P · Official', preset_p4: '4P · Official', preset_p5: '5P · Official', preset_p6: '6P · Official',
      preset_p7: '7P · Official', preset_p8: '8P · Official', preset_p9: '9P · Official', preset_p10: '10P · Official',
      night_intro_title: 'Everyone, close your eyes', btn_vote_start: 'Start voting',
      nav_setup: 'Setup', nav_cards: 'Cards', nav_rules: 'Rules',
      setup_title: 'Who is lying tonight', setup_sub: 'One night, one day. Deal, close eyes, swap, accuse.',
      players_label: 'Players', players_unit: '', players_hint: 'Include yourself. Official setups cover 3-10 players.',
      preset_label: 'Card setup', preset_custom: 'Custom',
      deck_label: 'Deck check', deck_need: '{0} more', deck_over: '{0} too many', deck_ok: 'Exactly {0} · ready',
      deck_rule: 'Cards = players + 3; the extra 3 sit face down in the center',
      role_list_label: 'Role mix', role_list_hint: 'Adjust counts within the official caps.',
      btn_deal: 'Deal · night falls', btn_deal_locked: 'Deck not balanced', btn_reset_deck: 'Use official setup', btn_clear_deck: 'Clear',
      adv_title: 'Advanced', adv_voice: 'Voice narration', adv_voice_hint: 'Off leaves subtitles and ambience only.',
      adv_rate: 'Speech rate', adv_wait: 'Action buffer', adv_wait_hint: 'Quiet time after each action, to close eyes and pass the device.',
      adv_lone: 'Lone wolf center peek', adv_amb: 'Ambience level', adv_vol_voice: 'Voice', adv_vol_sfx: 'FX', adv_vol_amb: 'Room tone',
      adv_show_deck: 'Show my starting card', adv_show_deck_hint: 'Official: each player confirms their card, then places it face down.',
      sec_warn: 'This board includes no-team roles (Tanner / Doppelganger / Prince / Cursed). Wins follow the three official cases.',
      alpha_note: 'Alpha Wolf in play: one extra Werewolf card sits in the center.',
      faction_wolf: 'Werewolves', faction_good: 'Village', faction_bad: 'Minion', faction_none: 'No Team',
      max_tag: 'max {0}',

      handoff_to: 'Pass the device to', handoff_player: 'Player {0}', handoff_others: 'Everyone else, close your eyes or look away.',
      handoff_hold: 'Hold to confirm', handoff_hold_short: 'Hold to look', handoff_release: 'Release to hide',
      handoff_done: 'Done · continue', handoff_sub_card: 'Confirm your card', handoff_sub_act: 'Confirm, then act',
      handoff_sub_group: 'Look together, then act', handoff_sub_vote: 'Pass it on when done',

      night_step: 'Act {0} / {1}', night_skip: 'Skip', night_pause: 'Pause', night_resume: 'Resume',
      night_replay: 'Replay', night_end: 'End game', night_tap_start: 'Tap to begin',
      night_you_are: 'Your card', night_your_team: 'Your team', night_alone: 'No ally at the table.',
      night_partners: 'Your allies', night_no_wolf: 'No Wolf is in play.', night_center: 'Center',
      night_center_pick: 'Pick a center card', night_pick_player: 'Pick a player', night_pick_two: 'Pick two players',
      night_pick_other: 'You cannot pick yourself.', night_pick_shielded: 'That card is shielded - it cannot be chosen.',
      night_seer_mode_player: 'Peek a player', night_seer_mode_center: 'Reveal two center cards', night_confirm: 'Confirm',
      night_swapped: 'Swap complete', night_swapped_note: 'Say nothing. Close your eyes.', night_new_card: 'Your new card',
      night_copied: 'You became {0}', night_copied_note: 'Rules: if it was a Wolf, Minion or Mason, act with them on their turn.',
      night_no_actor: 'No one holds this card. Auto-skip.', night_action_ready: 'Your turn', night_action_done: 'Done · eyes closed',
      night_subtitle_off: 'Voice is off. Follow the subtitles.', night_skip_action: 'Pass without acting', night_press: 'Tap to continue',
      night_shield_done: 'Player {0} is shielded - no swaps, no peeks all night.', night_shield_note: 'The shield is in place.',
      night_thumbs: 'Wolves, close your eyes and raise your thumbs so the Minion sees you.',
      night_dream_thumb: 'Dream Wolf, keep your eyes closed and raise your thumb - do not wake.',
      night_idiot_dir: 'Shift direction', night_left: 'Everyone left', night_right: 'Everyone right',
      night_pi_step1: 'Peek the first player', night_pi_step2: 'Peek a second player (optional)',
      night_pi_turned: 'You saw a Wolf - you are a Wolf now, stop peeking.',
      night_witch_swap: 'Give this center card to another player', night_extra_wolf: 'Extra Wolf card',

      day_title: 'Dawn', day_sub: 'Everyone opens their eyes. You may not check your card - fight for who you are now.',
      day_discuss: 'Speeches', day_start: 'Start', day_pause: 'Pause', day_reset: 'Reset', day_vote: 'Vote now',
      day_timer_hint: 'The next stage starts automatically.', day_dawn_line: 'Dawn breaks. Everyone, open your eyes.',
      day_first_speaker: 'Random first speaker: Player {0}', day_round: 'Round {0} / 2', day_speaking: 'Player {0} speaks',
      day_next: 'Next', day_end_speech: 'End speeches', day_free_title: 'Free discussion',
      day_free_hint: 'Two rounds done. One minute of open discussion, then the vote.',
      day_speech_hint: 'Starting from a random player, clockwise, two rounds.', day_begin: 'Begin the day',

      vote_title: 'Vote', vote_sub: 'Secret vote in turn. You may abstain, or vote for yourself.',
      vote_progress: '{0} / {1} voted', vote_handoff: 'Player {0} · your vote',
      vote_pick: 'Who do you vote for? (most votes, or tied for most, are out)', vote_abstain: 'Abstain',
      vote_confirm: 'Cast vote', vote_done: 'All votes cast', vote_tally: 'Tally', vote_out: 'Eliminated',
      vote_none_out: 'No one is eliminated', vote_tie: 'Tied for most - all are out',
      vote_hunter: 'Hunter', vote_hunter_line: 'Player {0} was the Hunter and took Player {1} along.',
      vote_hunter_none: 'The Hunter named no target.', vote_hunter_pick: 'Choose a player to die with you',
      vote_prince: 'Player {0} is the Prince and cannot be voted out.',

      result_title: 'Result', result_good: 'Village wins', result_wolf: 'Werewolves win', result_tanner: 'Tanner wins alone',
      result_fail: 'Everyone loses', result_none: 'No one is out',
      result_sub_good: 'At least one non-Minion Wolf was voted out.', result_sub_wolf: 'No Wolf was voted out, or only the Minion was.',
      result_sub_tanner: 'The Tanner was the only player voted out.', result_sub_fail: 'All tied or all abstained - nobody wins.',
      result_sub_none: 'No one is out; resolved by the official cases.',
      result_dead: 'Out', result_alive: 'Alive', result_initial: 'Start', result_final: 'Final',
      result_votes: '{0} votes', result_log: 'Night log', result_no_log: 'Nothing moved tonight.',
      result_again: 'Same setup again', result_back: 'Back to setup', result_reveal: 'Reveal everything',
      result_win_team: 'Winning side', result_share: 'Screenshot this round',
      log_swap: 'Player {0} and Player {1} swapped cards.', log_swap_center: 'Player {0} swapped with center card {1}.',
      log_swap_wolf: 'Player {0} was given the extra Wolf card.', log_peek: 'Player {0} looked at Player {1} ({2}).',
      log_peek_center: 'Player {0} looked at center card {1} ({2}).', log_copy: 'Player {0} became {1} ({2}).',
      log_shield: 'Player {0} shielded Player {1}.', log_rotate: 'Player {0} shifted everyone else {1} one seat.',
      log_pi: 'Player {0} is the Researcher, saw a Wolf, and became one.',
      log_curse: 'Player {0} was voted by a Wolf and became one.', log_none: 'No action',

      cards_title: 'Role cards', cards_sub: '22 official roles · printable · one A4 page',
      cards_mode_current: 'This setup', cards_mode_all: 'All roles',
      cards_dl_page: 'Download A4', cards_print: 'Print', cards_dl_card: 'Save card',
      cards_count: '{0} on this page', cards_fit_ok: 'Fits on one A4 page', cards_fit_small: 'Many cards - type auto-scaled',
      cards_hint_label: 'Action', cards_empty: 'Pick some roles first.', cards_exporting: 'Rendering at 300 DPI…',
      cards_saved: 'Saved to downloads', cards_print_blocked: 'Popup blocked - long-press the image to save, then print.',

      btn_close: 'Close', btn_back: 'Back', lang_btn: '中文', sound_on: 'Sound on', sound_off: 'Muted',
      toast_deck_bad: 'Cards must equal players + 3', toast_no_wolf: 'At least one Werewolf is required',
      toast_saved: 'Saved', toast_install: 'Added to home screen', toast_reset: 'Official setup restored',
      toast_voice_off: 'Voice off', toast_voice_on: 'Voice on', toast_prince: 'The Prince cannot be voted out',
      rules_title: 'Quick rules', rules_body: '',
      install_title: 'Install it like an app', install_ios: 'Safari → Share → Add to Home Screen',
      install_android: 'Chrome → Menu → Install app', install_btn: 'Got it',
      ios_audio_hint: 'On iPhone, turn off Silent mode and raise the volume.',
      stat_players: '{0} players', stat_cards: '{0} cards', stat_center: '3 in center', unknown: 'unknown'
    }
  };

  const RULES = {
    zh: [
      ['一句话', '壹夜狼只有一个夜晚和一个白天。白天发言后投票，得票最多的人里有狼，好人胜；否则狼胜。游戏中存在身份交换和阵营变换，你要为你最终的身份而战。'],
      ['准备', '按人数取 人数 + 3 张身份牌，随机发给每人一张；多出的 3 张暗置桌面中央。玩家确认自己的身份后，把牌暗置在面前。若用到狼人首领，桌面中央额外放 1 张狼人牌。'],
      ['夜晚顺序', '所有人闭眼，依次发动：哨兵 → 变形幽灵 → 睡狼（只伸拇指）→ 除睡狼与爪牙外的狼人阵营一同睁眼 → 狼人首领 → 神秘狼人 → 爪牙（狼人伸拇指）→ 守夜人 → 预言家 → 见习预言家 → 研究员 → 强盗 → 女巫 → 傻瓜 → 捣蛋鬼 → 酒鬼 → 失眠者。其他身份夜间不睁眼。'],
      ['白天', '所有人睁眼，不得再确认自己的身份牌。随机一名玩家开始，顺时针依次发言 2 轮；2 轮结束后自由讨论 1 分钟，然后投票。'],
      ['投票', '同时投票，可以弃票，也允许投自己。得票最多、或同为最多的人出局，出局者展示身份牌。王子不会被投票出局。'],
      ['情况 1：场上没有狼人阵营', '好人胜：所有人平票或所有人都弃票。第三方胜：厌世者单独被投出。共同失败：好人阵营被投出。'],
      ['情况 2：场上有狼人、神秘狼人、狼人首领、睡狼', '好人胜：至少一个除爪牙外的狼人阵营被投出。狼人胜：没有狼人阵营被投出，或者只投出了爪牙。第三方胜：厌世者单独被投出。共同失败：所有人平票或所有人都弃票。'],
      ['情况 3：只有爪牙，没有其他狼人阵营', '好人胜：爪牙被投出；或所有人平票 / 全部弃票。狼人胜：好人阵营被投出。第三方胜：厌世者单独被投出。'],
      ['变形幽灵', '看到狼人、爪牙或守夜人时，不立即行动，等到对应回合与他们一起睁眼；看到其他角色则当场执行该角色的技能。'],
      ['哨兵盾牌', '被放盾的身份牌整夜不可被交换，也不可被任何人查看。'],
      ['研究员 / 受诅咒者', '研究员查到狼人立即归狼队并停止查看；受诅咒者若被狼人投票，结算时归狼队。两者都会影响“狼人阵营是否被投出”的判定。']
    ],
    en: [
      ['In one line', 'One night, one day. After speeches everyone votes: if the top-voted player is a Wolf, the village wins; otherwise the Wolves win. Cards and teams change during the night - fight for who you are at the end.'],
      ['Setup', 'Take players + 3 cards and deal one to each player; the last three go face down in the center. Each player confirms their card, then places it face down. If the Alpha Wolf is in play, add one extra Werewolf card to the center.'],
      ['Night order', 'All close their eyes: Sentinel → Doppelganger → Dream Wolf (thumb only) → all Wolves except Dream Wolf and Minion wake together → Alpha Wolf → Mystic Wolf → Minion (Wolves raise thumbs) → Masons → Seer → Apprentice Seer → Researcher → Robber → Witch → Village Idiot → Troublemaker → Drunk → Insomniac. Every other role stays asleep.'],
      ['Day', 'Everyone opens their eyes and may no longer check their card. A random player starts; speeches go clockwise for two rounds, then one minute of free discussion, then the vote.'],
      ['Vote', 'Vote simultaneously; abstaining is allowed, and so is voting for yourself. The player(s) with the most votes - or tied for most - are out and reveal their cards. The Prince cannot be voted out.'],
      ['Case 1: no Wolf-team role in play', 'Village wins if all tie or all abstain. Third party wins if the Tanner is the only one out. Joint failure if a village player is out.'],
      ['Case 2: a Werewolf, Mystic Wolf, Alpha Wolf or Dream Wolf is in play', 'Village wins if at least one non-Minion Wolf-team player is out. Wolves win if no Wolf-team player is out, or only the Minion is. Third party wins if the Tanner is alone out. Joint failure if all tie or all abstain.'],
      ['Case 3: only the Minion, no other Wolf-team role', 'Village wins if the Minion is out, or if all tie / all abstain. Wolves win if a village player is out. Third party wins if the Tanner is alone out.'],
      ['Doppelganger', 'If the copied card is a Werewolf, Minion or Mason, do not act immediately - wake with them on their turn. Any other role is used immediately.'],
      ['Sentinel shield', 'A shielded card can never be swapped or looked at during the night.'],
      ['Researcher / Cursed', 'The Researcher becomes a Wolf the moment he sees one and stops peeking. The Cursed becomes a Wolf if any Wolf votes for him. Both change whether a Wolf-team player counts as voted out.']
    ]
  };

  root.ONUW = {
    APP_VER: APP_VER,
    ROLES: ROLES,
    ROLE_MAP: ROLE_MAP,
    FACTIONS: FACTIONS,
    WOLF_ROLES: WOLF_ROLES,
    SVG_PATHS: SVG_PATHS,
    getRoleSvg: getRoleSvg,
    PRESETS: PRESETS,
    VOICE_PACKS: VOICE_PACKS,
    DEFAULT_VOICE: DEFAULT_VOICE,
    T: T,
    RULES: RULES
  };
})(__HOST || (typeof window !== 'undefined' ? window : globalThis));

if (__HOST) module.exports = __HOST.ONUW;
