/* =========================================================================
   壹夜狼 · 月蚀议会 — 角色卡渲染
   同一套绘制代码同时服务：屏上预览 / 单卡导出 / 单页 A4（300 DPI）
   ========================================================================= */
(function (root) {
  'use strict';

  const D = root.ONUW;
  const ROLES = D.ROLES;
  const ROLE_MAP = D.ROLE_MAP;
  const FACTIONS = D.FACTIONS;
  const ADV_FACTION_NAME = {
    wolf: { zh: '狼', en: 'Wolf' },
    god: { zh: '神', en: 'God' },
    folk: { zh: '民', en: 'Folk' },
    third: { zh: '第三方', en: 'Third' },
    any: { zh: '无阵营', en: 'None' }
  };

  const C = {
    ink: '#241708',
    inkSoft: '#4a3421',
    inkFaint: '#6b5233',
    kraft0: '#f6ead2',
    kraft1: '#efdfc0',
    kraft2: '#e2cba4',
    kraft3: '#cfb083',
    line: '#7c5a2e',
    wolf: '#8d1c24',
    good: '#1f4670',
    bad: '#553a67',
    none: '#9a6412',
    special: '#9a6412',
    gold: '#a8823c'
  };

  const svgCache = new Map();
  const texCache = { tile: null, fibers: null };

  function svgImage(roleId, size) {
    const key = roleId + ':' + size;
    if (svgCache.has(key)) return Promise.resolve(svgCache.get(key));
    return new Promise(function (res) {
      const svg = (root.AdvData && root.AdvData.ICONS && root.AdvData.ICONS[roleId])
        ? root.AdvData.getSvg(roleId, C.ink, size)
        : D.getRoleSvg(roleId, C.ink, size);
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); svgCache.set(key, img); res(img); };
      img.onerror = function () { URL.revokeObjectURL(url); res(null); };
      img.src = url;
    });
  }

  /* 角色立绘位图（art/role/<id>.webp，1024 方图，超分）；无图时回退矢量线稿 */
  const artCache = new Map();

  function artImage(id) {
    if (artCache.has(id)) return Promise.resolve(artCache.get(id));
    return new Promise(function (res) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = function () { artCache.set(id, img); res(img); };
      img.onerror = function () { artCache.set(id, null); res(null); };
      img.src = 'art/role/' + id + '.webp';
    });
  }

  function imageFor(id, size) {
    const art = artCache.get(id);
    if (art) return art;
    return svgCache.get(id + ':' + size) || null;
  }

  function preload(ids, size) {
    const uniq = [];
    ids.forEach(function (id) { if (uniq.indexOf(id) === -1) uniq.push(id); });
    return Promise.all(uniq.map(function (id) {
      return artImage(id).then(function (art) {
        return art || svgImage(id, size || 340);
      });
    }));
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, rr); return; }
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  /* ---------------------------- 牛皮纸肌理 ---------------------------- */
  function makeTexture() {
    if (texCache.tile) return texCache;

    const t = document.createElement('canvas');
    t.width = 220; t.height = 220;
    const tc = t.getContext('2d');
    const img = tc.createImageData(220, 220);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 200 + Math.random() * 55;
      img.data[i] = v; img.data[i + 1] = v * 0.94; img.data[i + 2] = v * 0.82;
      img.data[i + 3] = 26 + Math.random() * 26;
    }
    tc.putImageData(img, 0, 0);
    // 纸纤维
    tc.globalAlpha = 0.5;
    for (let i = 0; i < 26; i++) {
      tc.strokeStyle = Math.random() > 0.5 ? 'rgba(120,92,52,0.20)' : 'rgba(255,250,236,0.30)';
      tc.lineWidth = 0.6 + Math.random() * 1.2;
      tc.beginPath();
      const y = Math.random() * 220, x = Math.random() * 220;
      tc.moveTo(x, y);
      tc.quadraticCurveTo(x + 40 + Math.random() * 70, y + (Math.random() * 12 - 6), x + 100 + Math.random() * 90, y + (Math.random() * 10 - 5));
      tc.stroke();
    }
    texCache.tile = t;
    return texCache;
  }

  function paintKraft(ctx, x, y, w, h, base) {
    const g = ctx.createLinearGradient(x, y, x + w * 0.6, y + h);
    g.addColorStop(0, C.kraft0);
    g.addColorStop(0.45, C.kraft1);
    g.addColorStop(0.8, C.kraft2);
    g.addColorStop(1, C.kraft3);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    const tex = makeTexture();
    const pat = ctx.createPattern(tex.tile, 'repeat');
    if (pat) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = pat;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }

    // 旧纸斑
    ctx.save();
    for (let i = 0; i < 7; i++) {
      const rx = x + Math.random() * w, ry = y + Math.random() * h;
      const r = Math.min(w, h) * (0.05 + Math.random() * 0.16);
      const rg = ctx.createRadialGradient(rx, ry, 0, rx, ry, r);
      rg.addColorStop(0, 'rgba(126,92,46,0.055)');
      rg.addColorStop(1, 'rgba(126,92,46,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(rx, ry, r, 0, Math.PI * 2); ctx.fill();
    }
    // 边缘压深
    const vg = ctx.createLinearGradient(x, y, x + w, y + h);
    vg.addColorStop(0, 'rgba(90,62,28,0.16)');
    vg.addColorStop(0.18, 'rgba(90,62,28,0)');
    vg.addColorStop(0.85, 'rgba(90,62,28,0)');
    vg.addColorStop(1, 'rgba(70,46,18,0.20)');
    ctx.fillStyle = vg;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  /* ---------------------------- 文本排版 ---------------------------- */
  function tokenize(text) {
    const out = [];
    let buf = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch)) {
        if (buf) { out.push(buf); buf = ''; }
        out.push(ch);
      } else if (ch === ' ') {
        if (buf) { out.push(buf); buf = ''; }
        out.push(' ');
      } else {
        buf += ch;
      }
    }
    if (buf) out.push(buf);
    return out;
  }

  function wrapLines(ctx, text, maxW, maxLines) {
    const tokens = tokenize(String(text || ''));
    const lines = [];
    let line = '';
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i];
      const test = line + tk;
      if (ctx.measureText(test).width > maxW && line.trim()) {
        lines.push(line.trim());
        line = tk === ' ' ? '' : tk;
        if (maxLines && lines.length >= maxLines) { line = ''; break; }
      } else {
        line = test;
      }
    }
    if (line.trim() && (!maxLines || lines.length < maxLines)) lines.push(line.trim());
    return lines;
  }

  function fitBlock(ctx, text, maxW, maxH, baseSize, minSize, weight, family, lhFactor) {
    const lh = lhFactor || 1.5;
    for (let size = baseSize; size >= minSize; size -= 1) {
      ctx.font = (weight || '400') + ' ' + size + 'px ' + family;
      const lines = wrapLines(ctx, text, maxW, 40);
      const total = lines.length * size * lh;
      if (total <= maxH) return { size: size, lines: lines, lineH: size * lh, ok: true };
    }
    ctx.font = (weight || '400') + ' ' + minSize + 'px ' + family;
    const maxLines = Math.max(1, Math.floor(maxH / (minSize * lh)));
    const lines = wrapLines(ctx, text, maxW, maxLines);
    return { size: minSize, lines: lines, lineH: minSize * lh, ok: false };
  }

  function bottomAvail(top, bottom) { return bottom - top; }

  function factionName(role, lang) {
    if (FACTIONS[role.faction]) return FACTIONS[role.faction][lang];
    const alt = ADV_FACTION_NAME[role.faction];
    return alt ? alt[lang] : (lang === 'zh' ? '无阵营' : 'None');
  }

  function factionColor(role) {
    if (role.faction === 'wolf') return C.wolf;
    if (role.faction === 'good') return C.good;
    if (role.faction === 'bad') return C.bad;
    if (role.faction === 'god') return C.good;
    if (role.faction === 'folk') return C.good;
    return C.none;
  }

  /* ---------------------------- 单卡绘制 ---------------------------- */
  // 以 width 为基准等比缩放，保证任意尺寸下版式一致
  const SERIF = '"Songti SC","Noto Serif SC","STSong",Georgia,"Times New Roman",serif';
  const SANS = '-apple-system,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",Arial,sans-serif';

  function drawCard(ctx, x, y, w, h, role, lang, img, index) {
    const s = w / 560;          // 以 560 宽为设计基准
    const pad = 26 * s;
    const report = { role: role.id, overflow: false, size: 0 };

    ctx.save();

    // 纸面
    paintKraft(ctx, x, y, w, h, C.kraft1);

    // 外框
    ctx.strokeStyle = 'rgba(90,62,28,0.55)';
    ctx.lineWidth = Math.max(1, 3 * s);
    ctx.strokeRect(x + 6 * s, y + 6 * s, w - 12 * s, h - 12 * s);
    ctx.strokeStyle = 'rgba(90,62,28,0.32)';
    ctx.lineWidth = Math.max(0.8, 1.4 * s);
    ctx.strokeRect(x + 13 * s, y + 13 * s, w - 26 * s, h - 26 * s);

    // 四角装饰
    const corner = 26 * s;
    ctx.strokeStyle = 'rgba(124,90,46,0.6)';
    ctx.lineWidth = Math.max(1, 2 * s);
    [[x + 18 * s, y + 18 * s, 1, 1], [x + w - 18 * s, y + 18 * s, -1, 1],
     [x + 18 * s, y + h - 18 * s, 1, -1], [x + w - 18 * s, y + h - 18 * s, -1, -1]]
      .forEach(function (p) {
        ctx.beginPath();
        ctx.moveTo(p[0] + corner * p[2], p[1]);
        ctx.lineTo(p[0], p[1]);
        ctx.lineTo(p[0], p[1] + corner * p[3]);
        ctx.stroke();
      });

    // 右上角：张数上限（每个角色只印一张卡，数量看这里）
    if (role.max) {
      const mFont = Math.max(9, Math.round(15 * s));
      ctx.font = '700 ' + mFont + 'px ' + SANS;
      const mtext = 'Max ' + role.max;
      const mw = ctx.measureText(mtext).width + 20 * s;
      const mh = mFont + 12 * s;
      const mx = x + w - mw - 18 * s;
      const my = y + 16 * s;
      roundRect(ctx, mx, my, mw, mh, mh / 2);
      ctx.fillStyle = 'rgba(120, 88, 44, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(110, 78, 38, 0.55)';
      ctx.lineWidth = Math.max(0.7, 1.2 * s);
      ctx.stroke();
      ctx.fillStyle = '#4a3421';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(mtext, mx + mw / 2, my + mh / 2 + 0.5);
    }

    // 顶部阵营徽章
    const fname = factionName(role, lang);
    const badgeFont = Math.max(9, Math.round(15 * s));
    ctx.font = '600 ' + badgeFont + 'px ' + SANS;
    const bw = ctx.measureText(fname).width + 30 * s;
    const bh = badgeFont + 12 * s;
    const bx = x + (w - bw) / 2, by = y + 30 * s;
    const fc = factionColor(role);
    roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.fillStyle = fc;
    ctx.fill();
    ctx.strokeStyle = 'rgba(250,240,214,0.5)';
    ctx.lineWidth = Math.max(0.8, 1.2 * s);
    ctx.stroke();
    ctx.fillStyle = '#fbf3e0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fname, x + w / 2, by + bh / 2 + 0.5);

    // 图案（封蜡圆章）
    const artR = Math.min(w * 0.19, h * 0.13);
    const artCx = x + w / 2;
    const artCy = by + bh + artR + 22 * s;
    const hasArt = !!img && img.naturalWidth > 0;
    const rgrad = ctx.createRadialGradient(artCx - artR * 0.35, artCy - artR * 0.4, artR * 0.1, artCx, artCy, artR);
    if (hasArt) {
      rgrad.addColorStop(0, 'rgba(46,31,58,0.98)');
      rgrad.addColorStop(0.7, 'rgba(26,17,36,0.98)');
      rgrad.addColorStop(1, 'rgba(14,9,22,0.99)');
    } else {
      rgrad.addColorStop(0, 'rgba(255,250,236,0.85)');
      rgrad.addColorStop(0.6, 'rgba(240,225,196,0.55)');
      rgrad.addColorStop(1, 'rgba(198,170,124,0.28)');
    }
    ctx.save();
    ctx.beginPath(); ctx.arc(artCx, artCy, artR, 0, Math.PI * 2);
    ctx.fillStyle = rgrad; ctx.fill();
    ctx.restore();

    if (hasArt) {
      // 立绘裁进圆内
      ctx.save();
      ctx.beginPath(); ctx.arc(artCx, artCy, artR - 1, 0, Math.PI * 2); ctx.clip();
      const isz = artR * 1.86;
      ctx.drawImage(img, artCx - isz / 2, artCy - isz / 2, isz, isz);
      ctx.restore();
      // 内圈暗角，让边缘收进去
      const vg = ctx.createRadialGradient(artCx, artCy, artR * 0.62, artCx, artCy, artR);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(10,6,16,0.55)');
      ctx.save();
      ctx.beginPath(); ctx.arc(artCx, artCy, artR, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = vg; ctx.fillRect(artCx - artR, artCy - artR, artR * 2, artR * 2);
      ctx.restore();
    }

    ctx.beginPath(); ctx.arc(artCx, artCy, artR, 0, Math.PI * 2);
    ctx.strokeStyle = hasArt ? 'rgba(196,158,96,0.9)' : 'rgba(124,90,46,0.55)';
    ctx.lineWidth = Math.max(1, 2.6 * s); ctx.stroke();
    ctx.beginPath(); ctx.arc(artCx, artCy, artR * 0.9, 0, Math.PI * 2);
    ctx.strokeStyle = hasArt ? 'rgba(196,158,96,0.28)' : 'rgba(124,90,46,0.25)';
    ctx.lineWidth = Math.max(0.7, 1 * s); ctx.stroke();

    // 名称
    const nameZh = role.name.zh;
    const nameEn = role.name.en;
    const nameSize = Math.max(14, Math.round(40 * s * (lang === 'en' ? 0.78 : 1)));
    let ny = artCy + artR + 34 * s;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.ink;
    ctx.font = '700 ' + nameSize + 'px ' + SERIF;
    const shownName = lang === 'zh' ? nameZh : nameEn;
    // 名称过长时压缩
    let ns = nameSize;
    while (ctx.measureText(shownName).width > w - pad * 2 && ns > 12) {
      ns -= 1; ctx.font = '700 ' + ns + 'px ' + SERIF;
    }
    ctx.fillText(shownName, x + w / 2, ny);

    // 副名
    ny += 20 * s;
    const subSize = Math.max(8, Math.round(14 * s));
    ctx.font = '500 ' + subSize + 'px ' + SANS;
    ctx.fillStyle = C.inkFaint;
    const sub = lang === 'zh' ? nameEn.toUpperCase() : nameZh;
    ctx.save();
    ctx.letterSpacing = (1.2 * s) + 'px';
    ctx.fillText(sub, x + w / 2, ny + subSize);
    ctx.restore();

    // 分隔线（中央菱形）
    const dy = ny + subSize + 18 * s;
    ctx.strokeStyle = 'rgba(124,90,46,0.45)';
    ctx.lineWidth = Math.max(0.8, 1.4 * s);
    ctx.beginPath();
    ctx.moveTo(x + pad + 8 * s, dy);
    ctx.lineTo(x + w / 2 - 12 * s, dy);
    ctx.moveTo(x + w / 2 + 12 * s, dy);
    ctx.lineTo(x + w - pad - 8 * s, dy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w / 2, dy - 5 * s);
    ctx.lineTo(x + w / 2 + 6 * s, dy);
    ctx.lineTo(x + w / 2, dy + 5 * s);
    ctx.lineTo(x + w / 2 - 6 * s, dy);
    ctx.closePath();
    ctx.fillStyle = 'rgba(124,90,46,0.55)';
    ctx.fill();

    /* ---------------- 正文与行动提示：整体居中，避免空洞 ---------------- */
    const textW = w - pad * 2;
    const showHint = !role.adv;
    const hintTextW = textW - 24 * s;
    const hLabel = lang === 'zh' ? '行动提示' : 'ACTION';
    const hLabelSize = Math.max(9, Math.round(12.5 * s));
    ctx.font = '700 ' + hLabelSize + 'px ' + SANS;
    const lw = ctx.measureText(hLabel).width;
    const capW = lw + 16 * s;
    const capH = hLabelSize + 9 * s;

    let hintSize = Math.max(9, Math.round(16 * s));
    const hintMin = Math.max(8, Math.round(8.4 * s));
    let hintLines = [];
    let hintH = 0;
    for (;;) {
      if (!showHint) { hintLines = []; hintH = 0; break; }
      ctx.font = '500 ' + hintSize + 'px ' + SANS;
      hintLines = wrapLines(ctx, role.hint[lang], hintTextW, 6);
      hintH = capH + 6 * s + hintLines.length * hintSize * 1.42 + 15 * s;
      if (hintH <= h * 0.30 || hintSize <= hintMin) break;
      hintSize -= 1;
    }
    if (showHint && hintLines.length >= 6) report.overflow = true;

    const bodyTop = dy + 16 * s;
    const gap = 16 * s;
    const bottomLimit = y + h - (role.adv ? 38 : 24) * s;
    const bodyAvail = Math.max(20 * s, bottomLimit - bodyTop - hintH - gap);
    const descMin = role.adv ? Math.max(10, Math.round(12 * s)) : Math.max(9, Math.round(9.5 * s));
    const latin = lang === 'en' ? 0.86 : 1;
    const baseSize = role.adv ? 39 : 31;
    const bigSize = role.adv ? 45 : 35;
    let fit = fitBlock(ctx, role.desc[lang], textW, bodyAvail, Math.round(baseSize * s * latin), descMin, '400', SERIF, 1.62);
    // 短文案留白偏多时再放大一档，长文案保持可读下限
    if (fit.lines.length * fit.lineH < bodyAvail * 0.55) {
      const bigger = fitBlock(ctx, role.desc[lang], textW, bodyAvail, Math.round(bigSize * s * latin), descMin, '400', SERIF, 1.62);
      if (bigger.ok) fit = bigger;
    }
    report.size = fit.size;
    if (!fit.ok) report.overflow = true;

    const descH = fit.lines.length * fit.lineH;
    const blockH = descH + gap + hintH;
    const slack = showHint ? Math.max(0, (bottomAvail(bodyTop, bottomLimit) - blockH) / 2) : 0;
    const descTop = bodyTop + slack;

    ctx.font = '400 ' + fit.size + 'px ' + SERIF;
    ctx.fillStyle = C.inkSoft;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    fit.lines.forEach(function (line, i) {
      ctx.fillText(line, x + pad, descTop + fit.lineH * (i + 0.84));
    });

    const hintTop = descTop + descH + gap;
    if (!showHint) {
      // 进阶版：正文独占版面，不画提示框
    } else {
    ctx.save();
    roundRect(ctx, x + pad, hintTop, textW, hintH, 9 * s);
    ctx.fillStyle = 'rgba(124,90,46,0.11)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(124,90,46,0.30)';
    ctx.lineWidth = Math.max(0.7, 1 * s);
    ctx.stroke();

    roundRect(ctx, x + pad + 10 * s, hintTop + 9 * s, capW, capH, capH / 2);
    ctx.fillStyle = fc;
    ctx.fill();
    ctx.fillStyle = '#fbf3e0';
    ctx.font = '700 ' + hLabelSize + 'px ' + SANS;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hLabel, x + pad + 10 * s + capW / 2, hintTop + 9 * s + capH / 2 + 0.5 * s);

    ctx.font = '500 ' + hintSize + 'px ' + SANS;
    ctx.fillStyle = C.inkSoft;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const hintTextTop = hintTop + 9 * s + capH + 7 * s;
    hintLines.forEach(function (line, i) {
      ctx.fillText(line, x + pad + 12 * s, hintTextTop + hintSize * 1.42 * (i + 0.78));
    });
    ctx.restore();
    }

    // 编号
    if (index) {
      ctx.font = '700 ' + Math.max(7, Math.round(10.5 * s)) + 'px ' + SANS;
      ctx.fillStyle = 'rgba(90,62,28,0.45)';
      ctx.textAlign = 'right';
      ctx.fillText(index, x + w - 20 * s, y + h - 20 * s);
    }

    ctx.restore();
    return report;
  }

  /* ---------------------------- 版式计算 ---------------------------- */
  function computeLayout(n, W, H, sc) {
    const k = sc || 1;
    const margin = 76 * k;
    const headerH = 190 * k;
    const footerH = 84 * k;
    const gap = 26 * k;
    const areaW = W - margin * 2;
    const areaH = H - margin * 2 - headerH - footerH;
    const RATIO = 0.665;   // 统一卡片比例，不随张数变形
    const MAXW = 1180 * k;

    let best = null;
    for (let cols = 1; cols <= 7; cols++) {
      const rows = Math.ceil(n / cols);
      const cwByW = (areaW - gap * (cols - 1)) / cols;
      const chByH = (areaH - gap * (rows - 1)) / rows;
      const cw = Math.min(cwByW, chByH * RATIO, MAXW);
      const ch = cw / RATIO;
      if (cw < 170 * k || ch < 240 * k) continue;
      if (rows * ch + gap * (rows - 1) > areaH + 1) continue;
      if (cols * cw + gap * (cols - 1) > areaW + 1) continue;
      const score = cw * cw;  // 同等比例下取最大卡面
      if (!best || score > best.score) best = { cols: cols, rows: rows, cw: cw, ch: ch, score: score };
    }
    if (!best) best = { cols: 4, rows: Math.ceil(n / 4), cw: 480, ch: 480 / RATIO, score: 0 };

    const totalW = best.cols * best.cw + (best.cols - 1) * gap;
    const totalH = best.rows * best.ch + (best.rows - 1) * gap;
    const startX = (W - totalW) / 2;
    const startY = margin + headerH + Math.max(0, (areaH - totalH) / 2);

    return {
      cols: best.cols, rows: best.rows, cw: best.cw, ch: best.ch, gap: gap,
      startX: startX, startY: startY, count: n,
      headerH: headerH, footerH: footerH, margin: margin
    };
  }

  function drawSheetHeader(ctx, W, n, lang, layout, sc) {
    const k = sc || 1;
    const cx = W / 2;
    const top = 74 * k;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.ink;
    ctx.font = '700 ' + Math.round(62 * k) + 'px ' + SERIF;
    ctx.save();
    ctx.letterSpacing = (6 * k) + 'px';
    ctx.fillText(lang === 'zh' ? '壹夜狼 · 角色卡' : 'ONE NIGHT · ROLE CARDS', cx, top + 38);
    ctx.restore();

    ctx.font = '500 ' + Math.round(22 * k) + 'px ' + SANS;
    ctx.fillStyle = C.inkFaint;
    ctx.save();
    ctx.letterSpacing = (3 * k) + 'px';
    ctx.fillText(lang === 'zh' ? '月蚀议会 · 单页 A4 · 300 DPI' : 'ECLIPSE COUNCIL · SINGLE A4 · 300 DPI', cx, top + 78);
    ctx.restore();

    const y = top + 104 * k;
    ctx.strokeStyle = 'rgba(124,90,46,0.5)';
    ctx.lineWidth = Math.max(1, 2 * k);
    ctx.beginPath();
    ctx.moveTo(cx - 360 * k, y); ctx.lineTo(cx - 26 * k, y);
    ctx.moveTo(cx + 26 * k, y); ctx.lineTo(cx + 360 * k, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, y - 9 * k); ctx.lineTo(cx + 11 * k, y); ctx.lineTo(cx, y + 9 * k); ctx.lineTo(cx - 11 * k, y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(124,90,46,0.6)';
    ctx.fill();

    ctx.font = '500 ' + Math.round(18 * k) + 'px ' + SANS;
    ctx.fillStyle = 'rgba(90,62,28,0.6)';
    ctx.textAlign = 'right';
    ctx.fillText(n + (lang === 'zh' ? ' 张' : ' cards'), W - layout.margin, y);
  }

  function drawSheetFooter(ctx, W, H, layout, lang, sc) {
    const k = sc || 1;
    const y = H - 52 * k;
    ctx.textAlign = 'center';
    ctx.font = '500 ' + Math.round(17 * k) + 'px ' + SANS;
    ctx.fillStyle = 'rgba(90,62,28,0.55)';
    const txt = lang === 'zh'
      ? '打印建议：A4 · 实际大小 100% · 单面 / 每人一张，余下三张作中心牌'
      : 'Print: A4 · 100% actual size · single sided / one per player, three for the center';
    ctx.fillText(txt, W / 2, y + 10 * k);
  }

  /* ---------------------------- 整页渲染 ---------------------------- */
  function renderSheet(roles, opts) {
    opts = opts || {};
    const lang = opts.lang === 'en' ? 'en' : 'zh';
    const scale = opts.scale || 1;
    const W = Math.round(2480 * scale);
    const H = Math.round(3508 * scale);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');

    // 底纸
    paintKraft(ctx, 0, 0, W, H, C.kraft0);
    ctx.fillStyle = 'rgba(255,248,232,0.35)';
    ctx.fillRect(0, 0, W, H);

    const sc = W / 2480;
    const layout = computeLayout(roles.length, W, H, sc);
    drawSheetHeader(ctx, W, roles.length, lang, layout, sc);
    drawSheetFooter(ctx, W, H, layout, lang, sc);

    const results = [];
    return preload(roles.map(function (r) { return r.id; }), Math.ceil(340 * scale)).then(function () {
      roles.forEach(function (role, i) {
        const col = i % layout.cols;
        const row = Math.floor(i / layout.cols);
        const inRow = Math.min(layout.cols, roles.length - row * layout.cols);
        const rowW = inRow * layout.cw + (inRow - 1) * layout.gap;
        const x = layout.startX + (layout.cols * layout.cw + (layout.cols - 1) * layout.gap - rowW) / 2 + col * (layout.cw + layout.gap);
        const y = layout.startY + row * (layout.ch + layout.gap);
        const img = imageFor(role.id, Math.ceil(340 * scale));
        const rep = drawCard(ctx, x, y, layout.cw, layout.ch, role, lang, img, String(i + 1).padStart(2, '0'));
        results.push(rep);
      });
      return { canvas: cv, layout: layout, reports: results };
    });
  }

  function renderCard(role, w, h, lang) {
    w = w || 700; h = h || 980;
    const cv = document.createElement('canvas');
    cv.width = Math.round(w); cv.height = Math.round(h);
    cv.style.width = '100%';
    cv.style.height = 'auto';
    const ctx = cv.getContext('2d');
    return preload([role.id], 340).then(function () {
      const img = imageFor(role.id, 340);
      drawCard(ctx, 0, 0, w, h, role, lang === 'en' ? 'en' : 'zh', img, null);
      return cv;
    });
  }

  let ROLE_SRC = null;
  function setRoles(list) { ROLE_SRC = list; }
  function rolesNow() { return ROLE_SRC || ROLES; }

  function cardListFor(counts, mode) {
    const list = [];
    if (mode === 'all') {
      rolesNow().forEach(function (r) { list.push(r); });
      return list;
    }
    /* 每个角色只印一张卡，张数用右上角的 Max N 角标表达 */
    rolesNow().forEach(function (r) {
      if ((counts[r.id] || 0) > 0) list.push(r);
    });
    return list;
  }

  /* 布局自检：任意张数都应收进单页 */
  function fitReport(count) {
    const layout = computeLayout(count, 2480, 3508);
    const bottom = layout.startY + layout.rows * layout.ch + (layout.rows - 1) * layout.gap;
    const right = layout.startX + layout.cols * layout.cw + (layout.cols - 1) * layout.gap;
    return {
      count: count,
      cols: layout.cols,
      rows: layout.rows,
      cardW: Math.round(layout.cw),
      cardH: Math.round(layout.ch),
      inside: bottom <= 3508 - 84 - 40 && right <= 2480 - 40,
      bottom: Math.round(bottom)
    };
  }

  root.ONUW.Cards = {
    renderSheet: renderSheet,
    renderCard: renderCard,
    cardListFor: cardListFor,
    setRoles: setRoles,
    computeLayout: computeLayout,
    fitReport: fitReport,
    svgImage: svgImage,
    drawCard: drawCard
  };
})(typeof window !== 'undefined' ? window : globalThis);
