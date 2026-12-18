const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'audit-google-auto-redesigned.html'), 'utf8');
const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function login(window) {
  await wait(300);
  const form = window.document.querySelector('#auditLoginForm');
  assert.ok(form, 'standalone app presents the demo sign-in gate');
  form.elements.username.value = 'audit';
  form.requestSubmit();
  await wait(40);
  assert.equal(window.document.querySelector('#auditAuthGate').hidden, true);
}
function boot() {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error.message));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', url: 'https://hesabrasi.test/', pretendToBeVisual: true, virtualConsole,
    beforeParse(window) {
      window.scrollTo = () => {}; window.alert = () => {}; window.confirm = () => true; window.print = () => {};
      window.HTMLCanvasElement.prototype.getContext = () => ({ font: '', measureText: text => ({ width: String(text).length * 8 }), fillText: () => {}, clearRect: () => {} });
      window.HTMLDialogElement.prototype.showModal = function () { this.open = true; this.setAttribute('open', ''); };
      window.HTMLDialogElement.prototype.close = function () { this.open = false; this.removeAttribute('open'); this.dispatchEvent(new window.Event('close')); };
    }
  });
  return { dom, window: dom.window, errors };
}

test('the root entry opens the user-supplied final application with the new visual shell', () => {
  assert.match(indexHtml, /audit-google-auto-redesigned\.html\?build=hesabrasi-preview-v3-loginless-20261218/);
  assert.ok(html.includes('hesabrasi-import-backup'), 'the redesigned source retains the final app backup/restore flow');
  assert.ok(html.includes('yearFilesContinue'), 'the final app yearly-file review logic remains present');
  assert.ok(html.includes('id="audit-redesign-shell-style"') || html.includes('audit-redesign-shell-style'), 'the presentation layer is installed');
  assert.ok(html.includes("shell.id='auditDesktopShell'"), 'the persistent desktop shell is part of the delivered build');
  assert.ok(html.indexOf('<section id="auditAuthGate"') < html.indexOf("style.id='audit-redesign-shell-style'"), 'the static login gate is in the initial HTML before app boot scripts');
  assert.match(html, /تأیید و ورود/);
  assert.doesNotMatch(html, /name="password"|data-password-toggle/);
});

test('the standalone app opens a login gate first, then a real dashboard with no intake form', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await wait(350);
  assert.ok(w.document.querySelector('#auditDesktopShell'));
  assert.equal(w.document.querySelector('#auditDesktopShell').hidden, true);
  assert.ok(w.document.querySelector('#auditAuthGate'), 'the independent demo sign-in page is present');
  assert.ok(w.document.querySelector('#auditLoginForm [name=username]'));
  assert.equal(w.document.querySelector('#auditLoginForm [name=password]'), null, 'the demo sign-in has no password field at all');
  assert.equal(w.document.querySelector('#auditLoginForm [name=username]').required, false, 'confirmation works even with no username');
  assert.ok(w.document.querySelector('#projectMeta'), 'the original case form remains available under case management');
  assert.ok(w.document.querySelector('#yearFilesContinue'), 'the original yearly-file workflow remains in the supplied app');
  assert.ok(w.document.querySelector('#importBackupDownload'), 'the original backup controls remain available');
  assert.ok(w.document.querySelector('.audit-product-nav'), 'the searchable taxonomy and case navigation are mounted');
  const form = w.document.querySelector('#auditLoginForm');
  form.elements.username.value = ''; form.requestSubmit();
  assert.equal(w.document.querySelector('#auditDashboard').hidden, false, 'empty credentials are accepted by the demo confirmation');
  assert.equal(w.document.querySelector('#auditDashboard').hidden, false);
  assert.equal(w.document.querySelector('#auditShellContent>.wrap').hidden, true);
  assert.equal(w.document.querySelector('#projectMeta').hidden, true);
  assert.equal(w.document.querySelectorAll('#auditDashboard input[type=file]').length, 0, 'the dashboard contains no Excel input');
  assert.deepEqual([...w.document.querySelectorAll('.audit-metric strong')].map(node=>node.textContent), ['۰','۰','۰','۰','۰'], 'empty workpaper status is shown as zero');
  assert.equal(w.document.querySelector('[data-product-view="details"]'), null, 'case details and file upload have a single manager entry point');
  assert.ok(w.document.querySelector('[data-product-view="files"]'));
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('case details and Excel intake share one manager view and preserve the selected state', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  assert.ok(w.document.querySelector('#auditDashboard'), 'the first post-login destination is the dashboard');
  w.document.querySelector('[data-product-view="files"]').click();
  assert.equal(w.eval('ENTRY.phase'), 'upload', 'file intake is reachable directly from the manager entry');
  assert.ok(w.document.querySelector('#homePick'), 'Excel intake is shown in case management');
  assert.equal(w.document.querySelector('#projectMeta').hidden, false, 'case details and file intake share the same manager screen');
  assert.equal(w.document.querySelector('#auditShellContent>.wrap').hidden, false, 'the intake workflow is available beside case metadata');
  w.document.querySelector('#metaCompany').value = 'نمونه شرکت';
  w.document.querySelector('#metaCompany').dispatchEvent(new w.Event('input', { bubbles: true }));
  w.document.querySelector('#metaContinue').click();
  await wait(40);
  assert.equal(w.document.querySelector('#projectMeta').hidden, false, 'case metadata remains editable in the unified manager');
  assert.equal(w.document.querySelector('#auditDashboard').hidden, true);
  assert.equal(w.document.querySelector('#auditShellContent>.wrap').hidden, false, 'Excel intake remains active after confirming details');
  assert.equal(w.document.querySelector('#auditShellCompany').textContent, 'نمونه شرکت');
  assert.equal(w.eval('SHEET_CFG.prep'), 'audit', 'the preparer is derived from the active demo user');
  assert.equal(w.eval('SHEET_CFG.rev'), '', 'reviewer remains blank');
  assert.ok(w.eval('SHEET_CFG.date') && !w.eval('SHEET_CFG.date').includes('/'), 'preparation date is automatically stored as Jalali month and year only');
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 1, 'the manager has a unique restorable tab');
  w.document.querySelector('#auditModuleNav [data-product-view="ai"]').click();
  assert.equal(w.document.querySelector('#auditAIWorkspace').hidden, false, 'AI is a separate workspace view');
  assert.equal(w.document.querySelector('#routerPanel').parentElement.id, 'auditAIControls', 'the existing provider/model connection panel is moved into AI');
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 2, 'AI and case management use distinct page tabs');
  [...w.document.querySelectorAll('.audit-doc-tab')].find(tab=>tab.dataset.auditTab==='view:files').querySelector('[data-audit-open-tab]').click();
  assert.equal(w.document.querySelector('#auditShellContent>.wrap').hidden, false, 'returning to the manager tab restores its intake view');
  assert.equal(w.document.querySelector('#projectMeta').hidden, false, 'returning preserves the unified case-details view');
  const navToggle = w.document.querySelector('#auditMobileNavToggle');
  navToggle.click();
  assert.equal(w.document.querySelector('#auditDesktopShell').classList.contains('audit-nav-collapsed'), true, 'desktop navigation can be collapsed');
  navToggle.click();
  assert.equal(w.document.querySelector('#auditDesktopShell').classList.contains('audit-nav-collapsed'), false, 'desktop navigation can be restored');
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('end users cannot create workpapers or subgroups, while developer registry entries appear in the live tree', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  const sidebar = w.document.querySelector('.audit-product-nav');
  assert.equal(sidebar.querySelector('[data-create-workpaper]'), null);
  assert.equal(sidebar.querySelector('[data-create-category]'), null);
  assert.equal(w.document.querySelector('#auditCreateWorkpaperDialog'), null);
  assert.equal(w.document.querySelector('#auditCreateCategoryDialog'), null);
  assert.ok(w.HesabrasiWorkpaperRegistry, 'the developer extension API is available without an end-user creation form');
  const categoryId = w.HesabrasiWorkpaperRegistry.registerCategory({id:'dev-category:cash-confirmations',title:'تأییدیه‌های نقد',parentId:'position-assets'});
  w.HesabrasiWorkpaperRegistry.registerWorkpaper({id:'dev-workpaper:cash-confirmation',title:'کاربرگ تأییدیه بانک',code:'CASH-CNF-01',categoryId,moduleId:'sample'});
  const search = w.document.querySelector('[data-catalog-search]');
  const positionBranch = w.document.querySelector('[data-catalog-category="position"]');
  positionBranch.open = false; await wait(15);
  search.value = 'CASH-CNF-01'; search.dispatchEvent(new w.Event('input', { bubbles: true }));
  const item = w.document.querySelector('.audit-product-tree .audit-tree-item:not([hidden]) .audit-tree-open[data-catalog-search-text*="cash-cnf-01"]');
  assert.ok(item, 'the developer-defined workpaper is discoverable by its stable code');
  assert.ok(positionBranch.open, 'search opens the path to the matching result');
  assert.ok(item.title.includes('تأییدیه‌های نقد'), 'the workpaper exposes its taxonomy path');
  search.value = ''; search.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(15);
  assert.equal(positionBranch.open, false, 'clearing search restores the previously collapsed taxonomy tree');
  assert.equal(w.HesabrasiWorkpaperRegistry.list()[0].categoryId, categoryId);
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('the main workpaper keeps its real mapping workflow and exposes searchable existing sheets in the desktop tree', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await wait(300);
  await login(w);
  const rows = [
    { 'کد حساب کل': '110', 'عنوان حساب کل': 'موجودی نقد', 'کد حساب معین': '1101', 'عنوان حساب معین': 'بانک', 'بدهکار': '100', 'بستانکار': '0', 'شرح ردیف': '', 'شرح سند': '', 'تاریخ': '1404/01/02' },
    { 'کد حساب کل': '210', 'عنوان حساب کل': 'پرداختنی‌های تجاری و سایر پرداختنی‌ها', 'کد حساب معین': '2101', 'عنوان حساب معین': 'پرداختنی', 'بدهکار': '0', 'بستانکار': '100', 'شرح ردیف': '', 'شرح سند': '', 'تاریخ': '1404/01/02' }
  ];
  w.eval(`FULL_ROWS=${JSON.stringify(rows)};ACCOUNT_ROWS=FULL_ROWS;currentHeaders=Object.keys(FULL_ROWS[0]);currentRows=FULL_ROWS.map(row=>Object.values(row));renderAccountStep(FULL_ROWS);ENTRY.phase='ready';CUR_MODULE='home';renderModuleHome();paint();window.sharedOpeningRestoreImport({mappingSettings:{standard:[]},lastOpeningNumbers:null});gotoModule('mainWorkpaper')`);
  assert.ok(w.document.querySelector('#mwMapDestination'), 'the final app’s genuine major-account mapping step is retained');
  for (let i = 0; i < rows.length; i++) {
    const destination = w.document.querySelector('#mwMapDestination');
    assert.ok(destination, `mapping selector remains available for account ${i + 1}`);
    destination.value = destination.options[1]?.value || '';
    destination.dispatchEvent(new w.Event('change', { bubbles: true }));
    w.document.querySelector('#mwMapSave').click();
  }
  assert.equal(w.document.querySelector('#mwMapFinish').disabled, false, 'the app still requires and accepts explicit mapping confirmation');
  w.document.querySelector('#mwMapFinish').click();
  await wait(100);
  const tree = w.document.querySelector('.audit-mw-tree');
  assert.ok(tree, 'the searchable workpaper tree is mounted after the real module workflow');
  assert.ok(tree.textContent.includes('صورت‌های مالی A-70 تا A-73'));
  assert.ok(tree.querySelector('[data-audit-mw-search]'));
  const search = tree.querySelector('[data-audit-mw-search]');
  search.value = '110';
  search.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.ok([...tree.querySelectorAll('[data-audit-tree-pair]')].some(pair => !pair.hidden && pair.textContent.includes('موجودی نقد')),
    'the tree filters the actual existing general-ledger workpapers using Latin digits');
  assert.equal(errors.length, 0, errors.join('\\n'));
});

test('theme selection persists globally and printed workpapers retain white A4 page rules', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  const button = w.document.querySelector('#themeBtn');
  assert.ok(button);
  button.click();
  const selected = w.document.documentElement.getAttribute('data-theme');
  assert.ok(['dark','light'].includes(selected));
  assert.equal(w.localStorage.getItem('audit-theme'), selected, 'theme choice is saved immediately');
  button.click();
  assert.notEqual(w.document.documentElement.getAttribute('data-theme'), selected, 'the theme toggles across the whole root document');
  assert.ok(/@page\s*\{[^}]*size:\s*A4/i.test(html), 'official workpaper print layout declares A4');
  assert.ok(/@media\s+print[\s\S]{0,2000}(?:background:\s*#fff|background-color:\s*white)/i.test(html), 'print styles preserve a white page independent of the selected screen theme');
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('ledger period detection accepts Persian and Gregorian dates but never silently sets legal period end', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`SHEET_CFG.year='';SHEET_CFG.periodEnd='';auditCurrentImportFile={name:'Ledger 1404-06-30.xlsx'};currentHeaders=['شماره سند','تاریخ سند'];FULL_ROWS=[{'شماره سند':'1','تاریخ سند':'۱۴۰۴/۰۱/۰۲'},{'شماره سند':'2','تاریخ سند':'2025-09-21'}];ACCOUNT_ROWS=FULL_ROWS;`);
  const detected = w.HesabrasiCaseMetadata.detect();
  assert.equal(detected.ok, true);
  assert.equal(detected.count, 2, 'Persian Jalali and Gregorian dates are both parsed');
  assert.equal(w.eval('SHEET_CFG.periodEnd'), '', 'the last ledger entry is not silently asserted as legal period end');
  assert.equal(w.eval('SHEET_CFG.year'), '1404', 'detected year is proposed only when the user has not entered one');
  assert.match(w.document.querySelector('#metaDateDetection').textContent, /ثابت نمی‌کند/);
  w.eval(`currentHeaders=['تاریخ سند','تاریخ ثبت'];FULL_ROWS=[{'تاریخ سند':'۱۴۰۴/۰۱/۰۲','تاریخ ثبت':'۱۴۰۴/۰۱/۰۳'}]`);
  assert.equal(w.HesabrasiCaseMetadata.detect().reason, 'ambiguous-date-sources', 'two equally plausible date columns require review');
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('one global tab represents a module while its internal stage changes, without replacing final modules', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await wait(300);
  await login(w);
  w.eval(`FULL_ROWS=[{'کد حساب کل':'61','عنوان حساب کل':'هزینه‌های اداری','کد حساب معین':'6101','عنوان حساب معین':'حقوق','بدهکار':100,'بستانکار':0,'شرح ردیف':'','شرح سند':'','تاریخ':'۱۴۰۴/۰۱/۰۲'}];ACCOUNT_ROWS=FULL_ROWS;currentHeaders=['fixture'];ENTRY.phase='ready';CUR_MODULE='home';renderModuleHome();paint();`);
  const nav = w.document.querySelector('#auditModuleNav');
  for (const id of ['sample', 'analysis', 'variance', 'sr', 'mainWorkpaper']) assert.ok(nav.querySelector(`[data-shell-module="${id}"]`), `missing actual module ${id}`);
  nav.querySelector('[data-shell-module="sample"]').click();
  assert.equal(w.eval('CUR_MODULE'), 'sample');
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 1);
  w.eval("gotoModule('sample','5')");
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 1, 'a stage change stays inside the same module tab');
  assert.ok(w.document.querySelector('.audit-doc-tab.is-active').textContent.includes('نمونه‌گیری'));
  nav.querySelector('[data-shell-module="analysis"]').click();
  assert.equal(w.eval('CUR_MODULE'), 'analysis');
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 2, 'a second real module creates one separate tab');
  [...w.document.querySelectorAll('.audit-doc-tab')].find(tab => tab.dataset.auditTab === 'sample').querySelector('[data-audit-open-tab]').click();
  assert.equal(w.eval('CUR_MODULE'), 'sample');
  assert.equal(w.eval('CUR_STEP'), '5', 'selecting a module tab restores its current internal stage');
  [...w.document.querySelectorAll('.audit-doc-tab')].find(tab => tab.dataset.auditTab === 'sample').querySelector('[data-audit-close-tab]').click();
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 1);
  assert.equal(errors.length, 0, errors.join('\n'));
});
