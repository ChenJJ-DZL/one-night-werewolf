/* H5 冒烟：node qa.js [baseUrl] */
const path = require('path');
const { chromium } = require(path.join(__dirname, '..', '_onuw-qa', 'node_modules', 'playwright'));
const fs = require('fs');

(async () => {
  const base = process.argv[2] || 'http://127.0.0.1:8901/index.html';
  const shots = path.join(__dirname, 'qa'); fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Users/chenj/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe' });
  const out = { base, errors: [], failed: [], checks: {} };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') out.errors.push(m.text()); });
  page.on('pageerror', e => out.errors.push('PAGEERROR ' + e.message));
  page.on('requestfailed', r => out.failed.push(r.url()));
  page.on('response', r => { if (r.status() >= 400) out.failed.push(r.status() + ' ' + r.url()); });

  await page.goto(base, { waitUntil: 'load' });
  await page.waitForSelector('.rcard');

  out.checks.cards = await page.locator('.rcard').count();
  out.checks.heroChips = (await page.locator('#heroChips').innerText()).replace(/\n/g, ' ');
  out.checks.countHint = await page.locator('#countHint').innerText();
  out.checks.artLoaded = await page.evaluate(() => Array.from(document.querySelectorAll('.rcard img')).filter(i => i.complete && i.naturalWidth > 0).length);

  // filters
  await page.click('#pri button[data-pri="P0"]');
  out.checks.p0Count = await page.locator('.rcard').count();
  await page.click('#pri button[data-pri="all"]');
  await page.click('#fchips .fchip[data-fam="wolf"]');
  out.checks.wolfCount = await page.locator('.rcard').count();
  await page.click('#fchips .fchip[data-fam="all"]');
  await page.fill('#q', '哈欠');
  await page.waitForTimeout(120);
  out.checks.searchYawn = await page.locator('.rcard').count();
  out.checks.searchYawnName = await page.locator('.rcard .rc-name').first().innerText().catch(() => '');
  await page.fill('#q', '');
  await page.waitForTimeout(120);

  // old sfx playback from card (troublemaker)
  const tmBtn = page.locator('.rcard[data-id="troublemaker"] .btn-old');
  await tmBtn.click();
  await page.waitForTimeout(700);
  out.checks.sfxSrc = await page.evaluate(() => { const p = document.getElementById('player'); return p.currentSrc.split('/').pop() + ' t=' + p.currentTime.toFixed(2) + ' paused=' + p.paused; });
  out.checks.sheetStaysClosed = !(await page.locator('#sheet').evaluate(el => el.classList.contains('open')));

  // 现行 / 新版 两个按钮（用户要求：卡片最下面一排改这两颗，直观对比）
  out.checks.drunkBtnLabels = await page.locator('.rcard[data-id="drunk"] .abtns button').allInnerTexts();
  out.checks.tmNewBtn = await page.locator('.rcard[data-id="troublemaker"] .abtns button').evaluateAll(els => els.map(e => ({t: e.textContent.trim(), off: e.classList.contains('off'), dis: e.disabled})));
  await page.click('.rcard[data-id="drunk"] .btn-new');
  await page.waitForTimeout(600);
  out.checks.newSrc = await page.evaluate(() => { const p = document.getElementById('player'); return p.currentSrc.split('/').slice(-2).join('/') + ' t=' + p.currentTime.toFixed(2) + ' paused=' + p.paused; });
  out.checks.newPlayingBtn = await page.locator('.rcard[data-id="drunk"] .btn-new').evaluate(el => el.classList.contains('playing'));
  out.checks.oldNotPlaying = await page.locator('.rcard[data-id="troublemaker"] .btn-old').evaluate(el => !el.classList.contains('playing'));
  // 再点同一颗：停止
  await page.click('.rcard[data-id="drunk"] .btn-new');
  await page.waitForTimeout(150);
  out.checks.newToggledOff = await page.evaluate(() => document.getElementById('player').paused);
  await page.click('.rcard[data-id="drunk"] .btn-old');
  await page.waitForTimeout(400);
  out.checks.oldAfterNew = await page.evaluate(() => document.getElementById('player').currentSrc.split('/').pop() + ' paused=' + document.getElementById('player').paused);
  await page.click('.rcard[data-id="drunk"] .btn-old');
  await page.screenshot({ path: path.join(shots, 'desktop-cards.png'), fullPage: false });

  // open sheet
  await page.click('.rcard[data-id="insomniac"] .rc-hook');
  await page.waitForSelector('#sheet.open');
  out.checks.sheetTitle = await page.locator('.sh-title').innerText();
  out.checks.sheetSeq = await page.locator('#seq li').count();
  out.checks.sheetScrollW = await page.locator('#sheetCard').evaluate(el => el.scrollWidth + '/' + el.clientWidth);
  out.checks.sheetBtns = await page.locator('.sh-actions button').allInnerTexts();
  await page.click('#tlPlay');
  await page.waitForTimeout(500);
  out.checks.tlFill = await page.locator('#tlFill').evaluate(el => el.style.width);
  out.checks.tlActive = await page.locator('#seq li.on').count();
  await page.screenshot({ path: path.join(shots, 'desktop-sheet.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  out.checks.sheetClosed = !(await page.locator('#sheet').evaluate(el => el.classList.contains('open')));

  // table
  await page.click('#tabs button[data-tab="table"]');
  await page.waitForSelector('#tbl tbody tr');
  out.checks.tableRows = await page.locator('#tbl tbody tr').count();
  out.checks.tableAB = await page.locator('#tbl tbody tr').first().locator('.abtns button').allInnerTexts();
  out.checks.tableOverflow = await page.locator('.tbl-wrap').evaluate(el => el.scrollWidth > el.clientWidth);
  await page.screenshot({ path: path.join(shots, 'desktop-table.png') });

  // night
  await page.click('#tabs button[data-tab="night"]');
  out.checks.nightRows = await page.locator('#ntNight .nt-row').count();
  out.checks.dayRows = await page.locator('#ntDay .nt-row').count();
  await page.screenshot({ path: path.join(shots, 'desktop-night.png'), fullPage: true });

  // spec
  await page.click('#tabs button[data-tab="spec"]');
  await page.waitForSelector('#auditRows .audit-row');
  out.checks.principles = await page.locator('#prin li').count();
  out.checks.famItems = await page.locator('#fam .fam-item').count();
  out.checks.auditRows = await page.locator('#auditRows .audit-row').count();
  out.checks.auditBad = await page.locator('#auditRows .audit-row.bad').count();
  await page.screenshot({ path: path.join(shots, 'desktop-spec.png'), fullPage: true });

  // mobile
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mp = await mctx.newPage();
  mp.on('console', m => { if (m.type() === 'error') out.errors.push('M:' + m.text()); });
  mp.on('pageerror', e => out.errors.push('M:PAGEERROR ' + e.message));
  await mp.goto(base, { waitUntil: 'load' });
  await mp.waitForSelector('.rcard');
  out.checks.mCards = await mp.locator('.rcard').count();
  out.checks.mHScroll = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await mp.screenshot({ path: path.join(shots, 'mobile-cards.png') });
  await mp.locator('.rcard[data-id="troublemaker"]').click();
  await mp.waitForSelector('#sheet.open');
  await mp.waitForTimeout(300);
  out.checks.mSheetScrollW = await mp.locator('#sheetCard').evaluate(el => el.scrollWidth + '/' + el.clientWidth);
  await mp.screenshot({ path: path.join(shots, 'mobile-sheet.png') });
  await mp.keyboard.press('Escape');
  await mp.locator('#tabs button[data-tab="night"]').click();
  await mp.waitForTimeout(200);
  await mp.screenshot({ path: path.join(shots, 'mobile-night.png') });

  await browser.close();
  console.log(JSON.stringify(out, null, 1));
})().catch(e => { console.error('QA FAIL', e); process.exit(1); });
