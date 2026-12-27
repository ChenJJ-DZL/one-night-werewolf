/* =========================================================================
   壹夜狼 · 月蚀议会 — 规则引擎（官方 28 牌版）
   发牌 / 17 幕夜序 / 换牌与盾牌 / 三种胜负情况
   ========================================================================= */
const __ONUW_DATA = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : null;

(function (root) {
  'use strict';

  const D = __ONUW_DATA || root.ONUW;
  const ROLES = D.ROLES;
  const ROLE_MAP = D.ROLE_MAP;
  const WOLF_ROLES = D.WOLF_ROLES;

  const AWAKE_WOLVES = ['werewolf', 'alphawolf', 'mysticwolf'];
  const DOppel_JOIN = ['werewolf', 'minion', 'mason'];

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      let j;
      if (root.crypto && root.crypto.getRandomValues) {
        const buf = new Uint32Array(1);
        root.crypto.getRandomValues(buf);
        j = buf[0] % (i + 1);
      } else {
        j = Math.floor(Math.random() * (i + 1));
      }
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  /* ---------------------------- 校验 ---------------------------- */
  function validate(counts, players) {
    let total = 0;
    Object.keys(counts).forEach(function (k) { total += counts[k] || 0; });
    const need = players + 3;
    const errors = [];
    if (total !== need) errors.push({ code: 'total', total: total, need: need });
    const wolfCards = ['werewolf', 'alphawolf', 'mysticwolf', 'dreamwolf'];
    const wolves = wolfCards.reduce(function (a, k) { return a + (counts[k] || 0); }, 0);
    if (wolves < 1) errors.push({ code: 'no_wolf' });
    ROLES.forEach(function (r) {
      if ((counts[r.id] || 0) > r.max) errors.push({ code: 'cap', role: r.id });
    });
    return { ok: errors.length === 0, total: total, need: need, errors: errors };
  }

  function buildDeck(counts) {
    const deck = [];
    ROLES.forEach(function (r) {
      const n = counts[r.id] || 0;
      for (let i = 0; i < n; i++) deck.push(r.id);
    });
    return deck;
  }

  /* ---------------------------- 新局 ---------------------------- */
  function createGame(config) {
    const players = config.players;
    const deck = shuffle(buildDeck(config.counts));
    const game = {
      players: players,
      created: Date.now(),
      opts: {
        loneWolf: config.loneWolf !== false,
        waitSec: config.waitSec || 10,
        showDeck: config.showDeck !== false
      },
      deck: deck,
      hand: deck.slice(0, players),
      center: deck.slice(players, players + 3),
      initialHand: deck.slice(0, players),
      initialCenter: deck.slice(players, players + 3),
      extraWolf: (config.counts.alphawolf || 0) > 0 ? 'werewolf' : null,
      shield: -1,
      doppel: null,
      piWolf: null,
      cursedWolf: null,
      log: [],
      votes: {},
      dead: [],
      winner: null,
      result: null
    };
    if (game.hand.length !== players) throw new Error('deck too short');
    return game;
  }

  function roleOf(game, i) { return game.hand[i]; }

  function effectiveRole(game, i) {
    if (game.hand[i] === 'doppelganger' && game.doppel && game.doppel.player === i) {
      return game.doppel.role;
    }
    return game.hand[i];
  }

  function factionOf(roleId) {
    const r = ROLE_MAP[roleId];
    return r ? r.faction : 'none';
  }

  function teamOfReal(game, i) {
    if (game.cursedWolf === i) return 'wolf';
    if (game.piwolf === i) return 'wolf';
    return factionOf(effectiveRole(game, i));
  }

  function isWolfTeam(game, i) {
    return teamOfReal(game, i) === 'wolf';
  }

  function hasRealWolf(game) {
    for (let i = 0; i < game.players; i++) {
      if (isWolfTeam(game, i)) return true;
    }
    return false;
  }

  function hasMinion(game) {
    for (let i = 0; i < game.players; i++) {
      if (effectiveRole(game, i) === 'minion') return true;
    }
    return false;
  }

  function wolfCardPlayers(game) {
    const list = [];
    for (let i = 0; i < game.players; i++) {
      if (WOLF_ROLES.indexOf(game.hand[i]) > -1) list.push(i);
      else if (game.hand[i] === 'doppelganger' && game.doppel && game.doppel.player === i &&
        WOLF_ROLES.indexOf(game.doppel.role) > -1) list.push(i);
    }
    return list.sort(function (a, b) { return a - b; });
  }

  function wolvesAwake(game) {
    const list = [];
    for (let i = 0; i < game.players; i++) {
      if (AWAKE_WOLVES.indexOf(game.hand[i]) > -1) list.push(i);
      else if (game.hand[i] === 'doppelganger' && game.doppel && game.doppel.player === i &&
        AWAKE_WOLVES.indexOf(game.doppel.role) > -1) list.push(i);
    }
    return list.sort(function (a, b) { return a - b; });
  }

  /* ---------------------------- 动作 ---------------------------- */
  function log(game, entry) {
    entry.seq = game.log.length + 1;
    game.log.push(entry);
  }

  function isShielded(game, i) { return game.shield === i; }

  function canTarget(game, i) {
    return i >= 0 && i < game.players && !isShielded(game, i);
  }

  function viewPlayer(game, actor, target) {
    if (!canTarget(game, target)) return null;
    log(game, { type: 'peek', actor: actor, target: target, role: game.hand[target] });
    return game.hand[target];
  }

  function peekCenter(game, actor, idx) {
    log(game, { type: 'peekCenter', actor: actor, center: idx, role: game.center[idx] });
    return game.center[idx];
  }

  function swapPlayers(game, a, b) {
    if (!canTarget(game, a) || !canTarget(game, b)) return false;
    const ra = game.hand[a], rb = game.hand[b];
    game.hand[a] = rb; game.hand[b] = ra;
    log(game, { type: 'swap', a: a, b: b });
    return true;
  }

  function swapWithCenter(game, p, c) {
    if (!canTarget(game, p)) return false;
    const rp = game.hand[p], rc = game.center[c];
    game.hand[p] = rc; game.center[c] = rp;
    log(game, { type: 'swapCenter', player: p, center: c });
    return true;
  }

  function swapExtraWolf(game, p) {
    if (!game.extraWolf || !canTarget(game, p)) return false;
    const rp = game.hand[p];
    game.hand[p] = game.extraWolf;
    game.extraWolf = rp;
    log(game, { type: 'swapWolf', player: p });
    return true;
  }

  function setShield(game, actor, p) {
    if (p === actor) return false;
    game.shield = p;
    log(game, { type: 'shield', actor: actor, target: p });
    return true;
  }

  function setDoppel(game, actor, target) {
    if (!canTarget(game, target)) return null;
    const role = game.hand[target];
    game.doppel = { player: actor, role: role, target: target };
    log(game, { type: 'copy', actor: actor, target: target, role: role });
    return role;
  }

  function rotateOthers(game, actor, dir) {
    const list = [];
    for (let i = 0; i < game.players; i++) {
      if (i !== actor && !isShielded(game, i)) list.push(i);
    }
    const n = list.length;
    if (n < 2) return false;
    const old = {};
    list.forEach(function (i) { old[i] = game.hand[i]; });
    list.forEach(function (i, k) {
      const to = list[(k + (dir > 0 ? 1 : n - 1)) % n];
      game.hand[to] = old[i];
    });
    log(game, { type: 'rotate', actor: actor, dir: dir > 0 ? 'right' : 'left' });
    return true;
  }

  function markPiwolf(game, actor) {
    game.piwolf = actor;
    log(game, { type: 'pi', actor: actor });
  }

  /* ---------------------------- 夜晚剧本 ---------------------------- */
  function buildStepsFor(present, wolfCount, loneWolfOn, counts) {
    const steps = [{
      type: 'intro',
      open: {
        zh: '所有人闭眼。把身份牌放在面前，不要再看。今夜开始。',
        en: 'Everyone, close your eyes. Place your card in front of you and do not look again. The night begins.'
      },
      close: { zh: '', en: '' },
      sting: 'nightfall'
    }];

    const push = function (roleId, openZh, openEn, closeZh, closeEn) {
      const r = ROLE_MAP[roleId];
      steps.push({
        type: 'role', roleId: roleId,
        open: { zh: openZh, en: openEn },
        close: { zh: closeZh, en: closeEn },
        flavor: r ? r.quote : null,
        voice: r ? r.voice : null,
        sting: roleId
      });
    };

    const lone = !!loneWolfOn && wolfCount === 1;
    const hasMinionCard = !!present.minion;
    const hasDream = !!present.dreamwolf;
    const cnt = counts || {};
    const masonN = cnt.mason || (present.mason ? 2 : 0);
    const hasPackMate = !!(present.werewolf || present.alphawolf || present.mysticwolf);

    if (present.sentinel) push('sentinel',
      '哨兵请睁眼。选一名玩家，把哨兵盾牌放在他的牌上；这张牌整夜不可被交换、也不可被查看。',
      'Sentinel, wake up. Shield one player: that card cannot be swapped or looked at all night.',
      '哨兵请闭眼。', 'Sentinel, close your eyes.');

    if (present.doppelganger) {
      /* 只点名本局真的在场的角色，没有爪牙/守夜人就不提 */
      const exZh = ['狼人'];
      const exEn = ['a Werewolf'];
      if (hasMinionCard) { exZh.push('爪牙'); exEn.push('Minion'); }
      if (present.mason) { exZh.push('守夜人'); exEn.push('Mason'); }
      const zhEx = exZh.length > 1 ? exZh.join('、') : exZh[0];
      const enEx = exEn.length > 1 ? exEn.slice(0, -1).join(', ') + ' or ' + exEn[exEn.length - 1] : exEn[0];
      push('doppelganger',
        '变形幽灵请睁眼。看一名玩家的身份并变成他。若他不是' + zhEx + '，立刻执行他的技能。',
        'Doppelganger, wake up. Look at one player and become that role. If it is not ' + enEx + ', use its skill now.',
        '变形幽灵请闭眼。', 'Doppelganger, close your eyes.');
    }

    if (present.dreamwolf) push('dreamwolf',
      hasPackMate
        ? '睡狼请闭眼伸出拇指，不要醒来。其他狼人睁眼时会看到你的拇指。'
        : '睡狼请闭眼伸出拇指，不要醒来。本局没有其他醒着的狼人，你独自一人。',
      hasPackMate
        ? 'Dream Wolf, keep your eyes closed and raise your thumb. Do not wake - the Wolves will see it.'
        : 'Dream Wolf, keep your eyes closed and raise your thumb. No other Wolf wakes tonight - you are alone.',
      '睡狼收回拇指。', 'Dream Wolf, lower your thumb.');

    if (present.werewolf || present.alphawolf || present.mysticwolf) {
      /* 狼队这一幕只说狼人自己的事：不提爪牙；没有睡狼牌就不提睡狼；
         独狼可看一张中心牌是狼人自带的技能，必须念出来。 */
      const zhOpen = hasDream
        ? '除睡狼以外的狼人请睁眼，互相确认同伴。睡狼会伸出拇指，不要叫醒他。'
        : '所有狼人请睁眼。';
      const enOpen = hasDream
        ? 'All Wolves except the Dream Wolf, open your eyes and confirm your pack. The Dream Wolf raises a thumb - do not wake him.'
        : 'All Wolves, open your eyes.';
      /* 这条是狼人自带的规则提示，不按本局狼数判断：只要规则开着就念，
         实体牌现场由玩家自己判断是否独狼。 */
      /* 中央牌数：标准 3 张；狼人首领在场时多一张额外狼牌 = 4 张 */
      const centerN = present.alphawolf ? 4 : 3;
      const zhLone = loneWolfOn
        ? '只有你一个狼人的话，可以从中间这' + (centerN === 4 ? '四' : '三') + '张牌里选一张看。'
        : '';
      const enLone = loneWolfOn
        ? ' If you are the only Wolf, pick one of the ' + centerN + ' cards in the center and look at it.'
        : '';
      push('werewolf', zhOpen + zhLone, enOpen + enLone,
        '狼人请闭眼。' + (hasDream ? '睡狼收回拇指。' : ''),
        'Wolves, close your eyes.' + (hasDream ? ' Dream Wolf, lower your thumb.' : ''));
    }

    if (present.alphawolf) push('alphawolf',
      '狼人首领请睁眼。把桌面中央额外的那张狼人牌，换给一名玩家。',
      'Alpha Wolf, wake up. Give the extra Werewolf card from the center to one player, taking their card.',
      '狼人首领请闭眼。', 'Alpha Wolf, close your eyes.');

    if (present.mysticwolf) push('mysticwolf',
      '神秘狼人请睁眼，查看一名玩家的身份。',
      'Mystic Wolf, wake up and look at one player card.',
      '神秘狼人请闭眼。', 'Mystic Wolf, close your eyes.');

    if (present.minion) {
      let zhM = '爪牙请睁眼。所有狼人闭眼伸出拇指，让你认出他们。';
      let enM = 'Minion, wake up. All Wolves close their eyes and raise their thumbs.';
      if (wolfCount === 0) {
        zhM += '本局没有狼人，你只能靠自己。';
        enM += ' No Wolves are in play.';
      } else if (hasDream && !hasPackMate) {
        zhM += '本局只有睡狼一只，它只会伸拇指，不会睁眼。';
        enM += ' The Dream Wolf is the only one - it raises a thumb, never its eyes.';
      }
      push('minion', zhM, enM,
        '狼人收回拇指，爪牙请闭眼。', 'Wolves, thumbs down. Minion, close your eyes.');
    }

    if (present.mason) push('mason',
      masonN >= 2
        ? '守夜人请睁眼，确认另一位守夜人。'
        : '守夜人请睁眼。本局只有你一位守夜人，没有队友可以确认。',
      masonN >= 2
        ? 'Masons, wake up and confirm each other.'
        : 'Mason, wake up. You are the only Mason in this game - there is no partner to confirm.',
      '守夜人请闭眼。', 'Masons, close your eyes.');

    if (present.seer) push('seer',
      '预言家请睁眼。查看一名玩家的身份，或者查看两张中心牌。',
      'Seer, wake up. Look at one player card, or at two center cards.',
      '预言家请闭眼。', 'Seer, close your eyes.');

    if (present.apprentice) push('apprentice',
      '见习预言家请睁眼，查看一张中心牌。',
      'Apprentice Seer, wake up and look at one center card.',
      '见习预言家请闭眼。', 'Apprentice Seer, close your eyes.');

    if (present.pi) push('pi',
      '研究员请睁眼。依次查看两名玩家的身份；一旦看到狼人，立刻变成狼人并停止查看。',
      'Researcher, wake up. Look at up to two players in turn; the moment you see a Wolf, you become one and stop.',
      '研究员请闭眼。', 'Researcher, close your eyes.');

    if (present.robber) push('robber',
      '强盗请睁眼。与一名玩家交换身份，然后查看你换到的新牌。',
      'Robber, wake up. Swap with one player, then look at the card you took.',
      '强盗请闭眼。', 'Robber, close your eyes.');

    if (present.witch) push('witch',
      '女巫请睁眼。查看一张中心牌，然后把它换给一名其他玩家。',
      'Witch, wake up. Look at one center card, then swap it with another player card.',
      '女巫请闭眼。', 'Witch, close your eyes.');

    if (present.idiot) push('idiot',
      '傻瓜请睁眼。选择向左或向右，把其他所有人的身份牌整体挪一个位置。',
      'Village Idiot, wake up. Choose left or right and shift every other player card one seat.',
      '傻瓜请闭眼。', 'Village Idiot, close your eyes.');

    if (present.troublemaker) push('troublemaker',
      '捣蛋鬼请睁眼。交换除你之外的另外两名玩家的身份牌，不要看。',
      'Troublemaker, wake up. Swap the cards of two players other than yourself, and do not look.',
      '捣蛋鬼请闭眼。', 'Troublemaker, close your eyes.');

    if (present.drunk) push('drunk',
      '酒鬼请睁眼。把你的牌和一张中心牌交换，不能看。',
      'Drunk, wake up. Swap your card with one center card, without looking.',
      '酒鬼请闭眼。', 'Drunk, close your eyes.');

    if (present.insomniac) push('insomniac',
      '失眠者请睁眼，看看自己现在的牌。',
      'Insomniac, wake up and look at the card you now hold.',
      '失眠者请闭眼。', 'Insomniac, close your eyes.');

    steps.push({
      type: 'dawn',
      open: { zh: '天亮了，请所有人睁眼。', en: 'Dawn breaks. Everyone, open your eyes.' },
      close: { zh: '', en: '' },
      sting: 'dawn'
    });
    return steps;
  }

  function buildSteps(game) {
    const present = {};
    const counts = {};
    game.hand.concat(game.center).forEach(function (id) {
      present[id] = true;
      counts[id] = (counts[id] || 0) + 1;
    });
    return buildStepsFor(present, wolfCardPlayers(game).length, game.opts.loneWolf, counts);
  }

  /* 实体牌播报版：只按配置决定念哪几幕，不需要发牌结果 */
  function buildNarrationSteps(counts, opts) {
    const present = {};
    Object.keys(counts).forEach(function (k) { if ((counts[k] || 0) > 0) present[k] = true; });
    const wolfCount = WOLF_ROLES.reduce(function (a, k) { return a + (counts[k] || 0); }, 0);
    const on = !opts || opts.loneWolf !== false;
    return buildStepsFor(present, wolfCount, on, counts);
  }

  /* ---------------------------- 夜间行动人 ---------------------------- */
  function actorsFor(game, roleId) {
    const list = [];
    for (let i = 0; i < game.players; i++) {
      if (game.hand[i] === roleId) list.push(i);
    }
    if (game.doppel && game.doppel.player != null && game.hand[game.doppel.player] === 'doppelganger') {
      const dp = game.doppel.player;
      if (DOppel_JOIN.indexOf(roleId) > -1 && game.doppel.role === roleId && list.indexOf(dp) === -1) {
        list.push(dp);
      }
    }
    if (roleId === 'werewolf') {
      return wolvesAwake(game);
    }
    return list.sort(function (a, b) { return a - b; });
  }

  /* ---------------------------- 投票与结算 ---------------------------- */
  function castVote(game, voter, target) {
    game.votes[voter] = (target === null || target === undefined) ? null : target;
  }

  function tallyVotes(game) {
    const tally = new Array(game.players).fill(0);
    Object.keys(game.votes).forEach(function (k) {
      const tg = game.votes[k];
      if (tg !== null && tg !== undefined) tally[tg] += 1;
    });
    return tally;
  }

  function eliminatedByVote(game) {
    const tally = tallyVotes(game);
    const max = Math.max.apply(null, tally.concat([0]));
    if (max <= 0) return { tally: tally, top: [], out: [], cancelled: [] };
    const top = [];
    tally.forEach(function (v, i) { if (v === max) top.push(i); });
    const cancelled = [];
    const out = top.filter(function (i) {
      if (effectiveRole(game, i) === 'prince') { cancelled.push(i); return false; }
      return true;
    });
    return { tally: tally, max: max, top: top, out: out, cancelled: cancelled };
  }

  function detectCurse(game, tally) {
    game.cursedWolf = null;
    for (let i = 0; i < game.players; i++) {
      if (game.hand[i] !== 'cursed') continue;
      let cursed = false;
      Object.keys(game.votes).forEach(function (k) {
        const voter = Number(k);
        if (Number(game.votes[k]) === i && isWolfTeam(game, voter)) cursed = true;
      });
      if (cursed) {
        game.cursedWolf = i;
        log(game, { type: 'curse', actor: i });
      }
    }
  }

  function resolve(game, hunterChoices) {
    const tally = tallyVotes(game);
    detectCurse(game, tally);

    const max = Math.max.apply(null, tally.concat([0]));
    const allSame = tally.every(function (v) { return v === tally[0]; });
    const top = [];
    if (max > 0) {
      tally.forEach(function (v, i) { if (v === max) top.push(i); });
    }

    // 王子不会被投票出局
    const cancelled = [];
    const voted = top.filter(function (i) {
      if (effectiveRole(game, i) === 'prince') { cancelled.push(i); return false; }
      return true;
    });

    const dead = voted.slice();
    const hunterShots = [];
    (hunterChoices || []).forEach(function (choice) {
      if (!choice) return;
      if (effectiveRole(game, choice.hunter) !== 'hunter') return;
      if (dead.indexOf(choice.hunter) === -1) return;
      const tg = choice.target;
      if (tg === null || tg === undefined) return;
      if (dead.indexOf(tg) === -1) dead.push(tg);
      hunterShots.push({ hunter: choice.hunter, target: tg });
    });

    const uniqueDead = dead.filter(function (v, i, a) { return a.indexOf(v) === i; })
      .sort(function (a, b) { return a - b; });

    const tannerAlone = uniqueDead.length === 1 &&
      effectiveRole(game, uniqueDead[0]) === 'tanner';

    const realWolf = hasRealWolf(game);
    const minion = hasMinion(game);
    const noWolfTeam = !realWolf && !minion;
    const onlyMinion = !realWolf && minion;

    let winner = null;
    let reason = '';

    if (allSame && max === 0) {
      // 所有人弃票
      if (noWolfTeam || onlyMinion) { winner = 'good'; reason = 'all_abstain_noWolf'; }
      else { winner = 'fail'; reason = 'all_abstain_wolf'; }
    } else if (allSame && max > 0) {
      // 所有人票数相同（全员平票）
      if (noWolfTeam || onlyMinion) { winner = 'good'; reason = 'all_tie_noWolf'; }
      else { winner = 'fail'; reason = 'all_tie_wolf'; }
    } else if (tannerAlone) {
      winner = 'tanner'; reason = 'tanner_alone';
    } else if (noWolfTeam) {
      const goodOut = uniqueDead.some(function (i) { return teamOfReal(game, i) === 'good'; });
      if (goodOut) { winner = 'fail'; reason = 'good_out_noWolf'; }
      else { winner = 'good'; reason = 'no_wolf_no_death'; }
    } else if (onlyMinion) {
      const minionOut = uniqueDead.some(function (i) { return effectiveRole(game, i) === 'minion'; });
      const goodOut = uniqueDead.some(function (i) { return teamOfReal(game, i) === 'good'; });
      if (minionOut && !goodOut) { winner = 'good'; reason = 'minion_out'; }
      else if (goodOut) { winner = 'wolf'; reason = 'good_out_minionCase'; }
      else { winner = 'good'; reason = 'minion_case_no_death'; }
    } else {
      const wolfOut = uniqueDead.some(function (i) {
        return teamOfReal(game, i) === 'wolf';
      });
      if (wolfOut) { winner = 'good'; reason = 'wolf_out'; }
      else { winner = 'wolf'; reason = 'no_wolf_out'; }
    }

    const players = [];
    for (let i = 0; i < game.players; i++) {
      players.push({
        index: i,
        initial: game.initialHand[i],
        final: game.hand[i],
        effective: effectiveRole(game, i),
        team: teamOfReal(game, i),
        votes: tally[i],
        dead: uniqueDead.indexOf(i) > -1,
        votedFor: game.votes[i] === undefined ? null : game.votes[i],
        cursed: game.cursedWolf === i,
        piwolf: game.piwolf === i,
        shielded: game.shield === i
      });
    }

    game.tally = tally;
    game.dead = uniqueDead;
    game.winner = winner;
    game.princeCancelled = cancelled;
    game.hunterShots = hunterShots;
    game.result = {
      winner: winner,
      reason: reason,
      dead: uniqueDead,
      tally: tally,
      max: max,
      allSame: allSame,
      tannerAlone: tannerAlone,
      realWolf: realWolf,
      minion: minion,
      noWolfTeam: noWolfTeam,
      onlyMinion: onlyMinion,
      cancelled: cancelled,
      hunterShots: hunterShots,
      players: players,
      center: game.center.slice(),
      initialCenter: game.initialCenter.slice(),
      extraWolf: game.extraWolf
    };
    return game.result;
  }

  /* ---------------------------- 日志文案 ---------------------------- */
  function describeLog(entry, lang) {
    const nm = function (i) { return lang === 'zh' ? (i + 1) + ' 号' : 'P' + (i + 1); };
    const rn = function (id) { const r = ROLE_MAP[id]; return r ? r.name[lang] : '?'; };
    switch (entry.type) {
      case 'peek':
        return lang === 'zh'
          ? nm(entry.actor) + ' 查看了 ' + nm(entry.target) + '（' + rn(entry.role) + '）'
          : nm(entry.actor) + ' peeked at ' + nm(entry.target) + ' (' + rn(entry.role) + ')';
      case 'peekCenter':
        return lang === 'zh'
          ? nm(entry.actor) + ' 查看了中心第 ' + (entry.center + 1) + ' 张（' + rn(entry.role) + '）'
          : nm(entry.actor) + ' looked at center card ' + (entry.center + 1) + ' (' + rn(entry.role) + ')';
      case 'swap':
        return lang === 'zh'
          ? nm(entry.a) + ' 与 ' + nm(entry.b) + ' 交换了身份'
          : nm(entry.a) + ' and ' + nm(entry.b) + ' swapped cards';
      case 'swapCenter':
        return lang === 'zh'
          ? nm(entry.player) + ' 与中心第 ' + (entry.center + 1) + ' 张交换了身份'
          : nm(entry.player) + ' swapped with center card ' + (entry.center + 1);
      case 'swapWolf':
        return lang === 'zh'
          ? nm(entry.player) + ' 的身份被换成额外的狼人牌'
          : nm(entry.player) + ' was given the extra Wolf card';
      case 'copy':
        return lang === 'zh'
          ? nm(entry.actor) + ' 变成了 ' + nm(entry.target) + '（' + rn(entry.role) + '）'
          : nm(entry.actor) + ' became ' + nm(entry.target) + ' (' + rn(entry.role) + ')';
      case 'shield':
        return lang === 'zh'
          ? nm(entry.actor) + ' 给 ' + nm(entry.target) + ' 放了哨兵盾牌'
          : nm(entry.actor) + ' shielded ' + nm(entry.target);
      case 'rotate':
        return lang === 'zh'
          ? nm(entry.actor) + ' 让其余所有人的身份向' + (entry.dir === 'right' ? '右' : '左') + '移了一位'
          : nm(entry.actor) + ' shifted everyone else ' + (entry.dir === 'right' ? 'right' : 'left') + ' one seat';
      case 'pi':
        return lang === 'zh'
          ? nm(entry.actor) + '（研究员）看到了狼，已变成狼人'
          : nm(entry.actor) + ' (Researcher) saw a Wolf and became one';
      case 'curse':
        return lang === 'zh'
          ? nm(entry.actor) + ' 被狼人投票，变成了狼人'
          : nm(entry.actor) + ' was voted by a Wolf and became one';
      default:
        return '';
    }
  }

  (root.ONUW || root).Engine = {
    validate: validate,
    buildDeck: buildDeck,
    createGame: createGame,
    buildSteps: buildSteps,
    buildNarrationSteps: buildNarrationSteps,
    roleOf: roleOf,
    effectiveRole: effectiveRole,
    factionOf: factionOf,
    teamOf: teamOfReal,
    isWolfTeam: isWolfTeam,
    hasRealWolf: hasRealWolf,
    hasMinion: hasMinion,
    wolfCardPlayers: wolfCardPlayers,
    wolvesAwake: wolvesAwake,
    actorsFor: actorsFor,
    canTarget: canTarget,
    viewPlayer: viewPlayer,
    peekCenter: peekCenter,
    swapPlayers: swapPlayers,
    swapWithCenter: swapWithCenter,
    swapExtraWolf: swapExtraWolf,
    setShield: setShield,
    setDoppel: setDoppel,
    rotateOthers: rotateOthers,
    markPiwolf: markPiwolf,
    castVote: castVote,
    tallyVotes: tallyVotes,
    eliminatedByVote: eliminatedByVote,
    resolve: resolve,
    describeLog: describeLog,
    shuffle: shuffle
  };
})(typeof module !== 'undefined' && module.exports ? __ONUW_DATA : (typeof window !== 'undefined' ? window : globalThis));

if (typeof module !== 'undefined' && module.exports) module.exports = __ONUW_DATA.Engine;
