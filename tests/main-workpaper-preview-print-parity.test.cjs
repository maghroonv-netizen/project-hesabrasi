'use strict';
// Browser test: the main workpaper print must reproduce the preview's row heights
// and text geometry exactly. Runs only when CHROMIUM_PATH points at a Chromium binary.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const html = fs.readFileSync(path.join(__dirname, '..', 'audit-google-auto-redesigned.html'), 'utf8');
const executablePath = process.env.CHROMIUM_PATH;
const wait = (page, ms) => page.waitForTimeout(ms);

async function openMainWorkpaper(browser) {
  const context = await browser.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://mw.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
  await page.goto('https://mw.test/', { waitUntil: 'load' });
  await wait(page, 500);
  const form = page.locator('#auditLoginForm');
  await form.locator('[name=username]').fill('تست');
  await form.evaluate(f => f.requestSubmit());
  await wait(page, 300);
  await page.evaluate(() => {
    window.print = () => {};
    document.body.classList.remove('meta-stage-active');
    const meta = document.getElementById('projectMeta'); if (meta) meta.hidden = true;
    SHEET_CFG.company = 'شرکت آزمایشی'; SHEET_CFG.year = '۱۴۰۴';
    currentHeaders = ['x']; FULL_ROWS = [];
    ACCOUNT_ROWS = [
      { 'شماره سند': '1', 'نوع سند': 'ابتدای سال', 'کد حساب کل': '01', 'عنوان حساب کل': 'موجودی نقد', 'کد حساب معین': '001', 'عنوان حساب معین': 'بانک', بدهکار: '100', بستانکار: '', تاریخ: '1404/01/01' },
      { 'شماره سند': '2', 'نوع سند': 'سند جاری', 'کد حساب کل': '01', 'عنوان حساب کل': 'موجودی نقد', 'کد حساب معین': '001', 'عنوان حساب معین': 'بانک', بدهکار: '50', بستانکار: '30' },
      { 'شماره سند': '3', 'نوع سند': 'سند جاری', 'کد حساب کل': '01', 'عنوان حساب کل': 'موجودی نقد', 'کد حساب معین': '', بدهکار: '10', بستانکار: '' },
      { 'شماره سند': '4', 'نوع سند': 'سند جاری', 'کد حساب کل': '02', 'عنوان حساب کل': 'سرمایه', 'کد حساب معین': '', بدهکار: '', بستانکار: '130' },
    ];
    gotoModule('mainWorkpaper');
    const shellWrap = document.querySelector('#auditShellContent>.wrap'); if (shellWrap) shellWrap.hidden = false;
  });
  await wait(page, 800);
  // Confirm the account-to-section mapping through the real controls.
  const link = async (code, key) => page.evaluate(([c, k]) => {
    if (c !== '01') document.querySelector(`[data-map-major="${c}"]`)?.click();
    const sel = document.getElementById('mwMapDestination'); sel.value = k; sel.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('mwMapSave').click();
  }, [code, key]);
  await link('01', 'A-70|1|5'); await wait(page, 300);
  await link('02', 'A-70|1|2'); await wait(page, 300);
  await page.evaluate(() => document.getElementById('mwMapFinish').click());
  await wait(page, 800);
  return { context, page, errors };
}

async function measureRows(page, selector) {
  return page.evaluate(sel => [...document.querySelectorAll(sel)].map(tr => ({
    cls: tr.className.replace(/\s+/g, '.'),
    mm: +(tr.offsetHeight * 25.4 / 96).toFixed(2),
  })), selector);
}

async function setRowHeight(page, kind, dy) {
  const handle = page.locator(`#mwPreview [data-mw-row-resize="${kind}"]`).first();
  await handle.scrollIntoViewIfNeeded();
  await wait(page, 150);
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  for (let k = 1; k <= 8; k++) { await page.mouse.move(x, y + dy * k / 8); await wait(page, 15); }
  await page.mouse.up(); await wait(page, 300);
}

async function comparePreviewAndPrint(page) {
  const preview = await measureRows(page, '#mwPreview .mw-paper-table tbody tr');
  await page.evaluate(() => document.getElementById('mwPrint').click());
  await wait(page, 250);
  await page.emulateMedia({ media: 'print' });
  await wait(page, 150);
  const print = await measureRows(page, '#printHost .mw-paper-table tbody tr');
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => { document.body.classList.remove('printing'); document.getElementById('printHost').replaceChildren(); });
  return { preview, print };
}

test('main workpaper print matches preview row heights by default and after manual resizing', { skip: !executablePath && 'Set CHROMIUM_PATH' }, async () => {
  const browser = await chromium.launch({
    executablePath,
    args: ['--no-sandbox', '--disable-gpu', '--no-zygote'],
    headless: true,
  });
  try {
    const { context, page, errors } = await openMainWorkpaper(browser);
    try {
      let result = await comparePreviewAndPrint(page);
      assert.deepEqual(result.print.map(r => r.mm), result.preview.map(r => r.mm), 'default row heights match');

      // Keyboard path: deterministic enlargement of the title row (0.5 mm per step).
      await page.evaluate(() => document.querySelector('#mwPreview [data-mw-row-resize="title"]').focus());
      for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowDown');
      await wait(page, 300);
      result = await comparePreviewAndPrint(page);
      assert.deepEqual(result.print.map(r => r.mm), result.preview.map(r => r.mm), 'a manually enlarged title row prints at the same height');
      assert.ok(result.print[0].mm > 8, `the enlarged title row is actually enlarged in print (got ${result.print[0].mm}mm)`);

      // Pointer path: dragging a handle changes preview and print identically.
      await setRowHeight(page, 'total', 60);
      result = await comparePreviewAndPrint(page);
      assert.deepEqual(result.print.map(r => r.mm), result.preview.map(r => r.mm), 'a dragged total row prints at the same height');

      assert.deepEqual(errors, [], 'no page errors');
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});
