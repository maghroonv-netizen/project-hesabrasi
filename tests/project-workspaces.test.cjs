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
  assert.ok(w.document.querySelector('[data-product-view="details"]'));
  assert.ok(w.document.querySelector('[data-product-view="files"]'));
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('case details and Excel intake are optional subviews inside case management', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  assert.ok(w.document.querySelector('#auditDashboard'), 'the first post-login destination is the dashboard');
  w.document.querySelector('[data-product-view="files"]').click();
  assert.equal(w.eval('ENTRY.phase'), 'upload', 'file intake is reachable without first entering case details');
  assert.ok(w.document.querySelector('#homePick'), 'Excel intake is shown only inside its case-management subview');
  assert.equal(w.document.querySelector('#auditPageHeading h1').textContent, 'ورود اطلاعات پرونده');
  w.document.querySelector('[data-product-view="details"]').click();
  assert.equal(w.document.querySelector('#projectMeta').hidden, false, 'case details reopen from their submenu');
  assert.equal(w.document.body.classList.contains('meta-stage-active'), true);
  assert.equal(w.getComputedStyle(w.document.querySelector('.wrap')).display, 'none', 'underlying upload UI is hidden to prevent overlap');
  w.document.querySelector('#metaCompany').value = 'نمونه شرکت';
  w.document.querySelector('#metaCompany').dispatchEvent(new w.Event('input', { bubbles: true }));
  w.document.querySelector('#metaContinue').click();
  await wait(30);
  assert.equal(w.document.querySelector('#projectMeta').hidden, true, 'saving details returns to the prior view');
  assert.equal(w.document.querySelector('#auditDashboard').hidden, true);
  assert.equal(w.document.querySelector('#auditShellContent>.wrap').hidden, false, 'the previous Excel-intake subview is restored');
  assert.equal(w.document.querySelector('#auditShellCompany').textContent, 'نمونه شرکت');
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('custom workpapers get unique persistent IDs, editable financial-statement taxonomy, status, favorites and recents', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  const sidebar = w.document.querySelector('.audit-product-nav');
  sidebar.querySelector('[data-create-category]').click();
  const categoryDialog = w.document.querySelector('#auditCreateCategoryDialog');
  const categoryForm = categoryDialog.querySelector('form');
  categoryForm.elements.parentId.value = 'position-assets';
  categoryForm.elements.title.value = 'سپرده‌های مسدودی';
  categoryForm.requestSubmit();
  const category = w.eval(`JSON.parse(localStorage.getItem('hesabrasi.workpaper-catalog.v1')).scopes['__بدون-نام-پرونده__::'].customCategories[0]`);
  assert.equal(category.title, 'سپرده‌های مسدودی');
  sidebar.querySelector('[data-create-workpaper]').click();
  const createForm = w.document.querySelector('#auditCreateWorkpaperDialog form');
  createForm.elements.title.value = 'کاربرگ سپرده‌های مسدودی';
  createForm.elements.categoryId.value = category.id;
  createForm.elements.purpose.value = 'کنترل محدودیت برداشت و تأییدیه بانک';
  createForm.requestSubmit();
  const custom = w.document.querySelector('#auditCustomWorkspace');
  assert.equal(custom.hidden, false);
  assert.ok(custom.textContent.includes('کاربرگ سپرده‌های مسدودی'));
  assert.ok(custom.textContent.includes('در حال انجام'), 'opening the new workpaper displays its in-progress status');
  const customRecord = w.eval(`JSON.parse(localStorage.getItem('hesabrasi.workpaper-catalog.v1')).scopes['__بدون-نام-پرونده__::'].customWorkpapers[0]`);
  assert.match(customRecord.id, /^custom-workpaper-/);
  assert.equal(customRecord.categoryId, category.id);
  assert.equal(customRecord.status, 'inProgress', 'opening the actual custom workpaper records an in-progress state');
  const amount = custom.querySelector('[data-row-field="amount"]');
  amount.value = '۱۲٬۵۰۰'; amount.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(custom.querySelector('[data-custom-total]').textContent, '۱۲٬۵۰۰', 'Persian digits and the Persian thousands separator parse as an integer amount');
  amount.value = '12.5'; amount.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(custom.querySelector('[data-custom-total]').textContent, 'نامعتبر', 'fractional rial amounts are rejected instead of silently rounded');
  amount.value = '-250'; amount.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.ok(custom.querySelector('[data-custom-total]').textContent.includes('۲۵۰') && /[−-]/.test(custom.querySelector('[data-custom-total]').textContent), 'negative integer amounts are supported with locale-aware formatting');
  const status = custom.querySelector('[data-custom-field="status"]');
  status.value = 'review'; status.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(w.eval(`JSON.parse(localStorage.getItem('hesabrasi.workpaper-catalog.v1')).scopes['__بدون-نام-پرونده__::'].statuses['${customRecord.id}']`), 'review');
  custom.querySelector('[data-custom-favorite]').click();
  assert.ok(w.eval(`JSON.parse(localStorage.getItem('hesabrasi.workpaper-catalog.v1')).scopes['__بدون-نام-پرونده__::'].favorites.includes('${customRecord.id}')`));
  const categorySelect = custom.querySelector('[data-custom-field="categoryId"]');
  categorySelect.value = 'group:A-70:0'; categorySelect.dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(30);
  assert.ok(custom.textContent.includes('دارایی‌های غیرجاری'), 'changing classification moves the custom workpaper into the new financial-statement branch');
  const globalSearch = w.document.querySelector('[data-catalog-search]');
  globalSearch.value = 'سپرده‌های مسدودی'; globalSearch.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.ok(w.document.querySelector('.audit-product-tree [data-catalog-open]'), 'global tree search finds the new item');
  assert.equal(errors.length, 0, errors.join('\\n'));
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
