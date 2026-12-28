const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { indexedDB } = require('fake-indexeddb');

const html = fs.readFileSync(path.join(__dirname, '..', 'audit-google-auto-redesigned.html'), 'utf8');
const storeScript = html.match(/<script>\s*(\/\* Local IndexedDB storage primitive[\s\S]*?)<\/script>/)?.[1];
assert.ok(storeScript, 'the app includes its IndexedDB storage primitive');

function makeStoreWindow() {
  const dom = new JSDOM('', { runScripts: 'dangerously', url: 'https://hesabrasi.test/', beforeParse(window) {
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: indexedDB });
  }});
  dom.window.eval(storeScript);
  return dom;
}

test('confirmed primary and annual source files survive closing and reopening the IndexedDB store', async t => {
  const dbName = `hesabrasi-persistence-test-${Date.now()}-${Math.random()}`;
  const firstDom = makeStoreWindow();
  const firstStore = firstDom.window.HesabrasiProjectStore.createStore({ dbName });
  t.after(async () => {
    await firstStore.close().catch(() => {});
    firstDom.window.close();
    const request = indexedDB.deleteDatabase(dbName);
    await new Promise(resolve => { request.onsuccess = request.onerror = request.onblocked = resolve; });
  });

  const mainFile = new Blob(['main workbook data'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const annualFile = new Blob(['annual workbook data'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const state = {
    schema: 1,
    file: mainFile,
    fileName: 'ledger.xlsx',
    sharedYears: { next: null, prior: { name: 'prior-year.xlsx', file: annualFile, headers: ['Account'], rows: [{ Account: '100' }] }, history: null },
    sourceRows: [['100', 12]],
    rows: [{ Account: '100', debit: 12 }],
    confirmed: true
  };
  const saved = await firstStore.save({ id: 'confirmed-primary-import', name: 'ledger.xlsx', state, expectedRevision: 0 });
  assert.equal(saved.revision, 1, 'save resolves only after IndexedDB commits');
  await firstStore.close();

  // A fresh store instance simulates a reload: only committed IndexedDB data remains.
  const reloadedDom = makeStoreWindow();
  const reloadedStore = reloadedDom.window.HesabrasiProjectStore.createStore({ dbName });
  t.after(async () => { await reloadedStore.close().catch(() => {}); reloadedDom.window.close(); });
  const restored = await reloadedStore.load('confirmed-primary-import');
  assert.equal(restored.revision, 1);
  assert.equal(restored.state.fileName, 'ledger.xlsx');
  assert.equal(await restored.state.file.text(), 'main workbook data');
  assert.equal(restored.state.sharedYears.prior.name, 'prior-year.xlsx');
  assert.equal(await restored.state.sharedYears.prior.file.text(), 'annual workbook data');
  assert.deepEqual(restored.state.sourceRows, [['100', 12]]);
  assert.deepEqual(await reloadedStore.list().then(rows => rows.map(row => row.id)), ['confirmed-primary-import']);
});

test('startup blocks the screen with a blurred restore message until saved files and settings finish loading', () => {
  assert.match(html, /id='importRestoreOverlay'[\s\S]*?role','status'[\s\S]*?aria-live','polite'/,
    'a live status overlay is mounted while local restoration starts');
  assert.match(html, /#importRestoreOverlay\{[^}]*z-index:2147483647[^}]*display:grid[^}]*backdrop-filter:blur\(9px\)/,
    'the dimmed blur overlay sits above the login screen and blocks interaction');
  assert.match(html, /در حال بررسی اطلاعات ذخیره‌شده/);
  assert.match(html, /در حال بازیابی فایل اکسل و تنظیمات پرونده/);
  assert.match(html, /finally\{restoreDone=true;overlay\.remove\(\);overlayStyle\.remove\(\);\}/,
    'the blocking screen is removed only after restore succeeds or reports its completion/failure');
});

test('asset and liability account titles stay on one line and shrink with manually narrowed columns', () => {
  assert.match(html, /\.mw-detail-open\{[^}]*white-space:nowrap[^}]*word-break:normal/,
    'account titles in the asset/liability workpaper are not allowed to wrap');
  assert.match(html, /dataset\.mwBaseFontSize/,
    'the title keeps its original font size so widening a column restores readable text');
  assert.match(html, /const minFont=allowSubMinimum\?4\*96\/72:6\*96\/72/,
    'automatic layouts preserve a readable minimum, while deliberate title resizing may go smaller but still readable');
  assert.match(html, /Math\.max\(minFont,current\*available\/needed\*\.97\)/,
    'when the user narrows a column below its automatic fit, the title font scales down proportionally instead of clipping');
  assert.match(html, /tables\.forEach\(table=>fitWorkpaperTitles\(table,true\)\)/,
    'the title is refitted during pointer and keyboard column resizing');
});

test('all main-workpaper columns enforce cell and header boundaries and use denser rows', () => {
  assert.match(html, /querySelectorAll\('tr'\)[\s\S]*?next\.lines<=content\.lines/,
    'column resizing measures every header and data row and cannot introduce more wrapping');
  assert.match(html, /state\.titles\.every\(title=>!title\.clientWidth\|\|title\.scrollWidth<=title\.clientWidth\+1\)/,
    'account titles must fit fully in one line before a narrower column is accepted');
  assert.match(html, /!cell\.classList\.contains\('mw-number'\)\|\|next\.clearance>=/,
    'numeric text keeps physical clearance from cell borders while resizing');
  assert.match(html, /\.mw-paper-table td\{height:2\.5mm/,
    'ordinary main-workpaper rows are reduced to the compact target height');
  assert.match(html, /\.mw-paper-table tbody td\{font-size:7pt;line-height:\.8\}/,
    'cell text fits inside 2.5 mm rows without crossing borders');
  assert.match(html, /button:not\(\.sheet button\):not\(\.mw-paper button\)/,
    'preview buttons avoid global 33 px touch-target sizing so screen rows match print rows');
  assert.match(html, /mw-paper \.mw-detail-open\{text-decoration:none!important/,
    'clickable account titles retain their action without adding print-only underlines');
  assert.match(html, /\.mw-paper\.mw-analysis \.mw-paper-table td\{height:2\.5mm/);
  assert.match(html, /\.mw-summary \.mw-paper-table td\{height:2\.5mm/);
  assert.match(html, /function fitMainWorkpaperHeaderTitles\(page\)[\s\S]*?if\(tops\.length<2\)return[\s\S]*?cell\.style\.fontSize=/,
    'only main-workpaper headers that wrap are proportionally reduced to fit their cells');
  assert.match(html, /heights\[kind\]=Math\.max\(2\.5,/,
    'manual row resizing can reach the new compact default');
  assert.match(html, /const target=clientY=>Math\.max\(2\.5,/,
    'dragging the main-workpaper row handle can also reach 2.5 mm');
  assert.match(html, /table:not\(\.sheet table\):not\(\.mw-paper(?:-table| table)\)/,
    'application-wide table padding cannot inflate main-workpaper preview rows');
  assert.match(html, /\.mw-control-items\{padding:1\.5mm 4mm;font-size:11pt;line-height:6\.5mm\}/,
    'the standard control list remains full-size rather than being compressed to compensate for row height');
});

test('the current case restores its open module, step, and main-workpaper location after reload', () => {
  assert.match(html, /hesabrasi\.workspace-session\.v1/,
    'the workspace route has a stable localStorage key');
  assert.match(html, /caseIdentity:workspaceCaseIdentity\(\),tabs:[\s\S]*?lastRoute:lastWorkspaceRoute/,
    'saved routes are scoped to the current imported case');
  assert.match(html, /state\.caseIdentity===workspaceCaseIdentity\(\)/,
    'a different case cannot reopen the prior case route');
  assert.match(html, /window\.__HESABRASI_RESTORE_WORKSPACE_SESSION__=restoreWorkspaceSession/,
    'the route is restored by the startup import-restore flow');
  assert.match(html, /openModule\(route\.module,route\.step\)/,
    'the latest valid module and step are reopened after the saved ledger becomes ready');
  assert.match(html, /workpaperLocation:lastWorkpaperLocation/,
    'main-workpaper sublocation is persisted along with the shell route');
  assert.match(html, /getLocation\(\)\{return \{view:String\(MW\.view/,
    'the active statement/account/detail is exposed for session persistence');
  assert.match(html, /audit-main-workpaper-location-changed/,
    'changing the active main-workpaper view triggers a session save');
});

test('main-workpaper links are autosaved with imports and included in portable backups', () => {
  assert.match(html, /audit-main-workpaper-mapping-changed/,
    'saving a main-workpaper account link notifies the import autosave adapter');
  assert.match(html, /window\.addEventListener\('audit-main-workpaper-mapping-changed',schedule\)/,
    'main-workpaper changes trigger a durable IndexedDB save');
  assert.match(html, /mainWorkpaperMapping=null[\s\S]*?mainWorkpaperMapping,/,
    'the durable project record captures the main-workpaper mapping state');
  assert.match(html, /localStorage\.setItem\(MW_MAPPING_STORAGE_PREFIX\+s\.mainWorkpaperMapping\.identity/,
    'restoring a project restores the account links before the workpaper can be reopened');
  assert.match(html, /اتصال حساب‌های کاربرگ اصلی/,
    'the portable backup explicitly identifies its included account links');
  assert.match(html, /برای انتقال به دستگاه دیگر، نسخه پشتیبان بگیرید و بازیابی کنید/,
    'the UI explains that browser storage is local rather than cross-device sync');
});

test('a confirmed Excel import can be saved even before the case name is entered', () => {
  const captureBody = html.match(/function capture\(\)\{([\s\S]*?)\n \}/)?.[1] || '';
  assert.doesNotMatch(captureBody, /SHEET_CFG\.company[\s\S]*?throw/,
    'case metadata must not block persistence of an already confirmed workbook');
  assert.match(html, /function valid\(s\)[\s\S]*?typeof s\.config\.company==='string';\}/,
    'a saved import with an empty company name remains valid and can be restored');
  assert.match(html, /audit-import-confirmed',\(\)=>\{sharedYearResetForSource\(\);schedule\(0\);\}/,
    'the confirmed Excel file is queued for storage immediately rather than waiting for the normal debounce');
});

test('the UI reports persistence-request outcomes and never claims data survives site-data deletion', () => {
  assert.ok(html.includes('requestStoragePersistence()'), 'the browser persistence API is requested');
  assert.ok(html.includes('ماندگاری ویژه در این مرورگر پشتیبانی نمی‌شود'));
  assert.ok(html.includes('مرورگر ماندگاری ویژه را نپذیرفت'));
  assert.ok(html.includes('پاک کردن داده‌های سایت همچنان این فایل‌ها را حذف می‌کند'));
  assert.ok(html.includes('ذخیره در مرورگر ناموفق بود؛ فایل اصلی و نگاشت جدید ممکن است پس از رفرش از دست بروند'));
});
