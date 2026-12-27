// 候选试听页冒烟：12 角色卡片（中/英）、点播放能起声、标记选用与导出正常、移动端无横向滚动
const { chromium } = require('C:/Users/chenj/WorkBuddy/小程序-游戏/_onuw-qa/node_modules/playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const outDir = path.join(__dirname, 'out', 'vd', 'qa');
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Users/chenj/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe' });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'zh-CN' });
  const page = await ctx.newPage();
  const errs = []; const bad = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
  page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().split('/').pop()); });
  await page.goto('http://127.0.0.1:8905/preview.html', { waitUntil: 'load' });
  await page.waitForSelector('.role');
  const out = { checks: {} };
  out.checks.rolesZh = await page.locator('.role').count();
  out.checks.candsZh = await page.locator('.cand').count();
  out.checks.firstIns = await page.locator('.role .ins').first().innerText();
  // 播放第一张卡的推荐候选
  const firstPlay = page.locator('.cand .play').first();
  await firstPlay.click();
  await page.waitForTimeout(700);
  out.checks.playing = await page.evaluate(() => { const a = document.getElementById('player'); return { file: a.currentSrc.split('/').pop(), t: +a.currentTime.toFixed(2), paused: a.paused, err: a.error ? a.error.code : null }; });
  out.checks.playBtnOn = await firstPlay.evaluate(el => el.classList.contains('playing'));
  await page.screenshot({ path: path.join(outDir, 'desktop-zh.png') });
  // 点候选 33 行，标记选用，确认「已选」计数
  await page.locator('.role').first().locator('.cand').nth(2).click();
  await page.waitForTimeout(150);
  out.checks.pickedText = await page.locator('#picked').innerText();
  out.checks.selBadge = await page.locator('.role').first().innerText();
  // 切到英文
  await page.locator('.tab[data-lang="en"]').click();
  await page.waitForTimeout(200);
  out.checks.rolesEn = await page.locator('.role').count();
  out.checks.firstEnText = await page.locator('.role .rtext').first().innerText();
  const enPlay = page.locator('.cand .play').nth(1);
  await enPlay.click();
  await page.waitForTimeout(600);
  out.checks.enPlaying = await page.evaluate(() => { const a = document.getElementById('player'); return { file: a.currentSrc.split('/').pop(), t: +a.currentTime.toFixed(2), paused: a.paused }; });
  // 导出
  await page.locator('.tab[data-lang="zh"]').click();
  await page.locator('#btn-export').click();
  await page.waitForTimeout(150);
  out.checks.exportText = (await page.locator('#out').innerText()).slice(0, 120);
  await page.screenshot({ path: path.join(outDir, 'desktop-export.png') });
  // 移动端
  const mctx = await browser.newContext({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const mp = await mctx.newPage();
  mp.on('pageerror', e => errs.push('M:' + e.message));
  await mp.goto('http://127.0.0.1:8905/preview.html', { waitUntil: 'load' });
  await mp.waitForSelector('.role');
  out.checks.mHScroll = await mp.evaluate(() => document.documentElement.scrollWidth + '/' + document.documentElement.clientWidth);
  await mp.screenshot({ path: path.join(outDir, 'mobile-zh.png') });
  out.checks.errs = errs.slice(0, 6);
  out.checks.bad = bad.slice(0, 6);
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
