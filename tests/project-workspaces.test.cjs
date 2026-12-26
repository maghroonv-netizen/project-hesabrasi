const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'audit-google-auto-redesigned.html'), 'utf8');
const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(check,label,timeout=8000){const start=Date.now();while(Date.now()-start<timeout){if(check())return;await wait(20);}throw new Error(label||'timed out waiting for UI state');}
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

test('company research is manual-only and never runs automatically during nature drafting', () => {
  const shippedSources = ['audit-google-auto-redesigned.html', 'audit-google-auto.html', 'hesabrasi-desktop-redesigned.html']
    .map(file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
  for (const source of shippedSources) {
    assert.doesNotMatch(source, /anaAutoCompanySearch|anaAutoCompanySearchParam|autoCompanySearch|anaCompanyAccountName|anaCompanySearch\(\{automatic:true\}\)/);
    assert.doesNotMatch(source, /جست‌وجوی خودکار نام شرکت|جست‌وجوی خودکار شرکت|جست‌وجو هنگام تهیه شرح ماهیت به‌صورت خودکار/);
    assert.doesNotMatch(source, /const natureWithoutCompanySearch=anaAIAuto/);
    assert.match(source, /جست‌وجو فقط با درخواست صریح شما و پس از تأیید ارسال انجام می‌شود/);
    assert.match(source, /id="anaCompanySearch"/, 'the separate experimental company-search control remains available');
    assert.match(source, /if\(!confirm\('فقط نام «'\+name\+/, 'manual search still requires the explicit cost/privacy confirmation');
    assert.match(source, /box\.querySelector\('#anaCompanySearch'\).*anaCompanySearch\(\)/, 'company research is initiated only from its manual control');
  }
});

test('main workpaper keeps long linked account titles on one line and compresses rows and controls safely', () => {
  const files = ['audit-google-auto-redesigned.html', 'audit-google-auto.html', 'hesabrasi-desktop-redesigned.html'];
  for (const file of files) {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert.match(source, /\.mw-detail-open\{[^}]*white-space:nowrap/,
      `${file}: linked account titles cannot wrap to a second line`);
    assert.match(source, /\.mw-paper-table thead tr:nth-child\(2\) th\{white-space:nowrap;overflow-wrap:normal;word-break:keep-all/,
      `${file}: debit and credit header words cannot break between letters`);
    assert.match(source, /function fitWorkpaperTitles\(root(?:,allowSubMinimum=false)?\)[\s\S]*?title\.style\.fontSize=next\+'px'/,
      `${file}: only an overlong title is reduced to fit its available width`);
    assert.match(source, /\.mw-paper-table td\{height:(?:2\.5|3\.4|3\.8|4\.5|5\.2)mm/,
      `${file}: workpaper rows remain compact and single-line`);
    assert.match(source, /Math\.max\((?:2\.5|3\.4|3\.8|5),Math\.min\(20,Math\.round\(value\*2\)\/2\)\)/,
      `${file}: manual row resizing remains available with a safe lower bound`);
    assert.match(source, /\.mw-controls-compact \.mw-control-items\{display:grid;grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/,
      `${file}: compact audit controls sit side by side in one row`);
  }
});

test('counterparty evidence shows debit and credit movements clearly and permits manual choice when unresolved', () => {
  const { window: w, errors } = boot();
  w.eval(`
    ACCOUNT_LEVELS=[{code:'کد حساب',title:'عنوان حساب'}];
    const voucher=(code,title,debit,credit,description)=>({'شماره سند':'E-500','تاریخ':'1404/02/03','شرح سند':'خرید آزمایشی','کد حساب':code,'عنوان حساب':title,'شرح ردیف':description,'بدهکار':debit,'بستانکار':credit});
    FULL_ROWS=ACCOUNT_ROWS=[
      voucher('100','حساب نمونه','500000000','0','ردیف حساب نمونه'),
      voucher('201','فروشنده الف','0','100000000','بخش نخست بستانکار'),
      voucher('201','فروشنده الف','0','200000000','بخش دوم همان حساب'),
      voucher('202','فروشنده ب','0','150000000','حساب دوم بستانکار')
    ];
    const ctx=CP_WS_CONTEXT=cpWorksheetBeginRender(),sample=FULL_ROWS[0];
    window.__cpModel=cpWorksheetModel(sample,ctx);
    cpWorksheetOpen(sample,ctx);
    const d=document.querySelector('#cpWorksheetDialog');
    window.__cpLedger={rows:d.querySelectorAll('.cp-ws-ledger-table tbody tr').length,accounts:[...d.querySelectorAll('.cp-ledger-account>b')].map(x=>x.textContent),debit:[...d.querySelectorAll('.cp-ws-ledger-table tbody tr')].map(x=>x.cells[1].textContent),credit:[...d.querySelectorAll('.cp-ws-ledger-table tbody tr')].map(x=>x.cells[2].textContent),totals:[...d.querySelectorAll('.cp-ws-ledger-table tfoot td')].map(x=>x.textContent),highlightedCandidates:d.querySelectorAll('.cp-ws-ledger-table tr.is-counterpart').length,checks:d.querySelectorAll('input[name=account]').length,checksInsideLedger:d.querySelectorAll('.cp-ws-ledger-table input[name=account]').length,legacyCards:d.querySelectorAll('.cp-ws-option').length,legacyReconcile:d.querySelectorAll('.cp-ws-reconcile').length,hasManualNote:d.textContent.includes('طرف حساب این سند خودکار مشخص نشده است'),tableHeaders:[...d.querySelectorAll('.cp-ws-ledger-table thead th')].map(x=>x.textContent.trim())};
    const choices=[...d.querySelectorAll('input[name=account]')];
    choices[0].checked=true;choices[0].dispatchEvent(new Event('change',{bubbles:true}));
    window.__cpSynced=choices.map(x=>x.checked);
    d.querySelector('[data-ledger-sort=credit]').click();
    window.__cpSortedCredit=[...d.querySelectorAll('.cp-ws-ledger-table tbody tr')].map(x=>x.cells[2].textContent);
    window.__cpSortedChecks=[...d.querySelectorAll('input[name=account]')].map(x=>x.checked);
    [...d.querySelectorAll('input[name=account]')].forEach(x=>x.checked=true);
    drawSheets=()=>{};
    d.querySelector('#cpWsForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
    window.__cpDecision=CP_WS_DECISIONS.get(sample);
    window.__cpSaved=cpWorksheetModel(sample,ctx);
  `);
  assert.deepEqual(errors, []);
  assert.equal(w.__cpModel.manualOnly, true, 'an unresolved voucher exposes human review choices, not an automatic match');
  assert.deepEqual(JSON.parse(JSON.stringify(w.__cpLedger)), {rows:4,accounts:['حساب نمونه','فروشنده الف','فروشنده الف','فروشنده ب'],debit:['۵۰۰٬۰۰۰٬۰۰۰','—','—','—'],credit:['—','۱۰۰٬۰۰۰٬۰۰۰','۲۰۰٬۰۰۰٬۰۰۰','۱۵۰٬۰۰۰٬۰۰۰'],totals:['جمع گردش سند (۴ ردیف)','۵۰۰٬۰۰۰٬۰۰۰','۴۵۰٬۰۰۰٬۰۰۰',''],highlightedCandidates:3,checks:3,checksInsideLedger:3,legacyCards:0,legacyReconcile:0,hasManualNote:true,tableHeaders:['شرح سند / ردیف','بدهکار ↕','بستانکار ↕','انتخاب حساب']});
  assert.deepEqual(Array.from(w.__cpSynced), [true,true,false], 'checking one line checks all lines for the same account without toggling another account');
  assert.deepEqual(Array.from(w.__cpSortedCredit), ['۲۰۰٬۰۰۰٬۰۰۰','۱۵۰٬۰۰۰٬۰۰۰','۱۰۰٬۰۰۰٬۰۰۰','—'], 'the credit header sorts the ledger while leaving every amount in the credit column');
  assert.deepEqual(Array.from(w.__cpSortedChecks), [true,false,true], 'sorting keeps the selected account checked across its rows');
  assert.ok(w.__cpDecision, 'submitting the visible evidence chooser stores the user decision');
  assert.equal(w.__cpDecision.keys.length, 2);
  assert.equal(w.__cpSaved.kind, 'manual');
  assert.deepEqual(Array.from(w.__cpSaved.names), ['فروشنده الف','فروشنده ب']);
  w.close();
});

test('fractional ledger amounts remain exact in calculations, are not blocked, and round only for display', () => {
  const sources = ['audit-google-auto-redesigned.html', 'audit-google-auto.html', 'hesabrasi-desktop-redesigned.html', 'hesabrasi-desktop.html']
    .map(file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
  for (const source of sources) {
    assert.doesNotMatch(source, /محاسبات کاربرگ تحلیل برای مبالغ اعشاری هنوز تکمیل نشده است/);
    assert.doesNotMatch(source, /Number\.isSafeInteger\(n0|Number\.isSafeInteger\(debit|Number\.isSafeInteger\(balance|Number\.isSafeInteger\(item\.amount/);
    assert.ok(source.includes('function auditDecimalSumRows('), 'every shipped app version has exact decimal aggregation helpers');
    assert.ok(source.includes("const referenceExtra=m.orientation==='landscape'?7:5;"));
  }
  const { window: w, errors } = boot();
  w.eval(`
    window.__decimalInput=auditDecimalParse('10.03');
    window.__decimalTotal=auditDecimalRawString(auditDecimalAdd(auditDecimalRequired('10.03'),auditDecimalRequired('0.07')));
    window.__decimalDisplay=auditDecimalIntegerDisplay(auditDecimalRequired('10.03'));
    window.__analysisDisplay=fa(10.03);
    window.__fractionBlocked=auditFractionAffected('analysis');
    ACCOUNT_LEVELS=[{label:'معین',code:'کد حساب معین',title:'عنوان حساب معین'}];
    FULL_ROWS=ACCOUNT_ROWS=[
      {'کد حساب معین':'100','عنوان حساب معین':'حساب نمونه','شماره سند':'V-1','تاریخ':'۱۴۰۴/۰۱/۰۱','شرح سند':'سند آزمایشی','نوع سند':'روزانه','شرح ردیف':'ثبت بدهکار','بدهکار':'10.03','بستانکار':'0'},
      {'کد حساب معین':'100','عنوان حساب معین':'حساب نمونه','شماره سند':'V-1','تاریخ':'۱۴۰۴/۰۱/۰۱','شرح سند':'سند آزمایشی','نوع سند':'روزانه','شرح ردیف':'ثبت بستانکار','بدهکار':'0','بستانکار':'10.03'}
    ];
    window.__decimalAnalysis=anaAnalyze({levelIdx:0,code:'100',title:'حساب نمونه'});
    window.__balancedVoucherIssues=anaIssues({rows:FULL_ROWS,عنوان:'حساب نمونه'});
    window.__fractionalYearResult=anaYValidate('{\"items\":[{\"row\":1,\"amount\":0.03}],\"explanation\":\"شاهد\"}',{ledger:[['افتتاحیه','1','0','1'],['گردش','0','0.05','0.95']],startExact:auditDecimalRequired('1')});
    window.__fractionalYearText=anaYText({startExact:auditDecimalRequired('1'),end:0.95},window.__fractionalYearResult);
  `);
  assert.deepEqual(errors, []);
  assert.equal(w.__decimalInput.ok, true);
  assert.equal(w.__decimalInput.value, 1003n);
  assert.equal(w.__decimalInput.scale, 2);
  assert.equal(w.__decimalTotal, '10.10', 'decimal aggregation is exact before presentation');
  assert.equal(w.__decimalDisplay, '۱۰', '10.03 is displayed as the rounded integer 10');
  assert.equal(w.__analysisDisplay, '۱۰', 'analysis output also displays rounded whole amounts');
  assert.equal(w.__fractionBlocked, false, 'fractions alone do not block the analysis workflow');
  assert.equal(w.__decimalAnalysis.debit, 10.03);
  assert.equal(w.__balancedVoucherIssues.length, 0, 'balanced decimal vouchers are not diagnosed as mismatches');
  assert.equal(w.__fractionalYearResult.total.value, 3n);
  assert.equal(w.__fractionalYearResult.total.scale, 2);
  assert.match(w.__fractionalYearText, /۰ ریال/);
  w.close();
});

test('the root entry opens the user-supplied final application with the new visual shell', () => {
  assert.match(indexHtml, /audit-google-auto-redesigned\.html\?build=hesabrasi-sampling-hints-tabs-columns-20261218-r6/);
  assert.match(html, /<meta name="application-version" content="hesabrasi-sampling-hints-tabs-columns-20261218-r6">/, 'the latest sampling workspace has a distinct application version');
  assert.ok(html.includes('hesabrasi-import-backup'), 'the redesigned source retains the final app backup/restore flow');
  assert.ok(html.includes('yearFilesContinue'), 'the final app yearly-file review logic remains present');
  assert.ok(html.includes('id="audit-redesign-shell-style"') || html.includes('audit-redesign-shell-style'), 'the presentation layer is installed');
  assert.ok(html.includes("shell.id='auditDesktopShell'"), 'the persistent desktop shell is part of the delivered build');
  assert.ok(html.indexOf('<section id="auditAuthGate"') < html.indexOf("style.id='audit-redesign-shell-style'"), 'the static login gate is in the initial HTML before app boot scripts');
  assert.match(html, /تأیید و ورود/);
  assert.match(html, /#auditAuthGate[^}]*font-family:"B Nazanin","BNazanin","Nazanin","HesabrasiVazir",Tahoma,sans-serif/);
  assert.ok(html.includes('body.audit-shell-active,body.audit-shell-active *{font-family:"B Nazanin","BNazanin","Nazanin","HesabrasiVazir",Tahoma,sans-serif!important}'), 'the login, dashboard, and every module prefer B Nazanin with the bundled Persian font as fallback');
  assert.ok(html.includes('میزکار یکپارچه حسابرسی')&&!html.includes('یکپارچهٔ حسابرسی'), 'login heading avoids a detached combining hamza and uses the compact wording');
  assert.ok(!html.includes('\u0647\u0654')&&!html.includes('\u06c0'), 'application copy uses plain Persian heh, not heh-with-hamza variants');
  assert.ok(html.includes('.audit-login-brand h1{max-width:16ch')&&html.includes('font-size:clamp(21px,2.8vw,30px)'), 'login heading font size fits responsively');
  assert.doesNotMatch(html, /name="password"|data-password-toggle/);
});

test('sampling worksheet auto-fits by default while retaining small manual handles without a full-height guide', () => {
  assert.ok(html.includes("function rowSizePanel(owner,summaryRows=false,section=''){\n return '';\n}"), 'row-height panel renderer no longer returns UI');
  assert.doesNotMatch(html, /class="row-size-panel/);
  assert.match(html, /function sampleAutoColumnVector\(source,m\)/, 'column widths are computed from displayed cell contents');
  assert.match(html, /data-col-resize=/, 'the user can still drag a small handle at a column boundary');
  assert.doesNotMatch(html, /col-resize-guide|col-resize-tooltip|sample-col-tools/, 'resizing has no full-height blue guide, tooltip, or extra toolbar button');
});

test('sampling preview hides the automatic-pagination status after pages are prepared', () => {
  assert.doesNotMatch(html, /صفحه‌بندی خودکار:/);
  assert.match(html, /badge\.textContent='';badge\.style\.display='none'/);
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
  assert.equal(w.document.querySelector('.audit-metrics'), null, 'the dashboard summary metric cards are removed');
  assert.equal(w.document.querySelector('.audit-quick-grid'), null, 'the quick-access panel is removed');
  assert.doesNotMatch(w.document.querySelector('#auditDashboard').textContent,/دسترسی سریع|کل کاربرگ‌ها|شروع‌شده|در حال انجام|تکمیل‌شده \/ نهایی|نیازمند بررسی/);
  const uploadStatus=w.document.querySelector('.audit-case-status');
  assert.equal(uploadStatus.querySelector('b').textContent,'فایل اکسل بارگذاری نشده');
  assert.match(uploadStatus.querySelector('small').textContent,/فایل اکسل اسناد.*بارگذاری کنید/);
  assert.doesNotMatch(uploadStatus.textContent,/پس از بارگذاری|این پیام حذف می‌شود/,'internal behavior notes are not shown to end users');
  assert.ok(w.document.querySelector('#auditDashboard .audit-no-files [data-product-view="files"]'),'the dashboard gives a direct action to upload the Excel file');
  assert.equal(w.document.querySelector('#auditDashboard .audit-dashboard-case'),null,'the duplicate active-company card is removed');
  assert.match(w.document.querySelector('#auditDashboard').textContent,/سلام، حسابرس/,'the first dashboard greeting is shown before file upload');
  assert.doesNotMatch(w.document.querySelector('#auditDashboard').textContent,/دفتر آمادهٔ رسیدگی/);
  assert.match(w.document.querySelector('#auditDashboard').textContent,/اکسل‌های بارگذاری‌شده/,'the dashboard reports the uploaded Excel inventory');
  assert.equal(w.document.querySelectorAll('#auditDashboard [data-product-view="files"]').length,1,'there is only one upload call to action');
  assert.equal(w.document.querySelector('[data-product-view="details"]').disabled, true, 'profile details are visible but unavailable until an Excel upload');
  assert.equal(w.document.querySelector('#editProjectMeta').disabled,true,'the header profile shortcut is also locked before upload');
  assert.ok(w.document.querySelector('[data-product-view="files"]'));
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('column-mapping confirmation paints the blurred spinner before scanning imported rows', async t => {
  const {dom,window:w,errors}=boot();t.after(()=>w.close());await login(w);
  w.eval(`currentHeaders=EXPECTED.slice();currentRows=[EXPECTED.map(field=>field==='بدهکار'?100:field==='بستانکار'?100:field==='شماره سند'?'1':field==='ردیف سند'?'1':'نمونه')];CP_LAB_META.excelRowNums=Int32Array.from([2]);ENTRY.phase='cols';CUR_MODULE='home';render(EXPECTED,currentRows);const original=auditLedgerBalance;window.__mappingOverlayVisible=false;auditLedgerBalance=function(...args){window.__mappingOverlayVisible=!document.querySelector('#auditBusyOverlay').hidden;return original.apply(this,args);};`);
  const confirm=w.document.querySelector('#confirmBtn');assert.ok(confirm,'column mapping confirmation is available');confirm.click();
  await waitFor(()=>w.__mappingOverlayVisible,'mapping overlay is visible before the imported-row balance scan');
  await waitFor(()=>w.eval("ENTRY.phase==='opening'"),'column mapping finishes and opens the opening-balance review');
  assert.equal(w.__mappingOverlayVisible,true,'the whole-page spinner overlay is visible during mapping validation');
  await wait(500);
  assert.equal(w.document.querySelector('#auditBusyOverlay').hidden,true,'the overlay clears after mapping and preparation complete');
  assert.equal(errors.length,0,errors.join('\\n'));
});

test('Excel intake comes first and case details are a separate post-upload view', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  assert.ok(w.document.querySelector('#auditDashboard'), 'the first post-login destination is the dashboard');
  w.document.querySelector('[data-product-view="files"]').click();
  assert.equal(w.eval('ENTRY.phase'), 'upload', 'file intake is reachable directly from the manager entry');
  assert.ok(w.document.querySelector('#homePick'), 'Excel intake is shown in case management');
  assert.equal(w.document.querySelector('#projectMeta').hidden, true, 'case details are hidden during Excel intake');
  assert.equal(w.document.querySelector('#auditShellContent>.wrap').hidden, false, 'the upload workflow is shown independently');
  assert.equal(w.document.querySelector('[data-product-view="details"]').disabled, true, 'case details cannot be entered before uploading the ledger');
  w.eval(`FULL_ROWS=[{'کد حساب کل':'61','عنوان حساب کل':'هزینه‌ها','کد حساب معین':'6101','عنوان حساب معین':'نمونه','بدهکار':100,'بستانکار':0,'تاریخ':'۱۴۰۴/۱۲/۲۰'}];ACCOUNT_ROWS=FULL_ROWS;currentHeaders=['تاریخ'];auditCurrentImportFile={name:'اسناد-۱۴۰۴.xlsx'};CP_LAB_META.file={name:'اسناد-۱۴۰۴.xlsx'};CP_LAB_META.sheet='اسناد';ENTRY.phase='ready';`);
  w.document.dispatchEvent(new w.Event('audit-ledger-loaded'));
  assert.equal(w.eval('SHEET_CFG.year'),'1404','the year is detected immediately after the mapped Excel ledger loads');
  assert.equal(w.eval('SHEET_CFG.periodEnd'),'1404/12/29','the fiscal year-end is silently filled before profile details are opened');
  w.dispatchEvent(new w.Event('audit-import-confirmed'));
  await wait(20);
  assert.equal(w.document.querySelector('[data-product-view="details"]').disabled, false, 'case details become available after an Excel upload');
  assert.equal(w.document.querySelector('#editProjectMeta').disabled,false,'the profile shortcut unlocks with the uploaded ledger');
  w.document.querySelector('[data-product-view="details"]').click();
  assert.equal(w.document.querySelector('#projectMeta').hidden, false, 'case details open in their own screen');
  assert.equal(w.document.querySelector('#auditShellContent>.wrap').hidden, true, 'upload controls are not mixed with case metadata');
  w.document.querySelector('#metaCompany').value = 'نمونه شرکت';
  w.document.querySelector('#metaCompany').dispatchEvent(new w.Event('input', { bubbles: true }));
  w.document.querySelector('#metaContinue').click();
  await wait(40);
  assert.equal(w.document.querySelector('#projectMeta').hidden, true, 'confirmation exits the separate metadata view');
  assert.equal(w.document.querySelector('#auditDashboard').hidden, false, 'confirmation returns to the dashboard');
  assert.equal(w.document.querySelector('#auditShellContent>.wrap').hidden, true, 'confirming case details does not reopen the upload workflow');
  assert.doesNotMatch(w.document.querySelector('#auditDashboard').textContent,/دفتر آمادهٔ رسیدگی|سلام، حسابرس/,'after upload the dashboard greeting is replaced by the file workspace');
  assert.match(w.document.querySelector('#auditDashboard').textContent,/اسناد-۱۴۰۴.xlsx/,'the dashboard names the uploaded Excel file');
  assert.match(w.document.querySelector('#auditDashboard').textContent,/برگه: اسناد/,'the dashboard names the selected workbook sheet');
  assert.equal(w.document.querySelector('#auditShellCompany').textContent, 'نمونه شرکت');
  assert.equal(w.eval('SHEET_CFG.prep'), 'audit', 'the preparer is derived from the active demo user');
  assert.equal(w.eval('SHEET_CFG.rev'), '', 'reviewer remains blank');
  assert.ok(w.eval('SHEET_CFG.date') && !w.eval('SHEET_CFG.date').includes('/'), 'preparation date is automatically stored as Jalali month and year only');
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 2, 'upload and profile details remain independently restorable');
  assert.equal([...w.document.querySelectorAll('.audit-doc-tab')].some(tab=>tab.dataset.auditTab==='view:dashboard'),false,'the dashboard is not represented as a tab');
  w.document.querySelector('#auditModuleNav [data-product-view="ai"]').click();
  assert.equal(w.document.querySelector('#auditAIWorkspace').hidden, false, 'AI is a separate workspace view');
  assert.equal(w.document.querySelector('#routerPanel').parentElement.id, 'auditAIControls', 'the existing provider/model connection panel is moved into AI');
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 3, 'AI, upload and profile details use distinct page tabs while dashboard stays un-tabbed');
  [...w.document.querySelectorAll('.audit-doc-tab')].find(tab=>tab.dataset.auditTab==='view:files').querySelector('[data-audit-open-tab]').click();
  assert.equal(w.document.querySelector('#auditShellContent>.wrap').hidden, false, 'returning to the manager tab restores its intake view');
  assert.equal(w.document.querySelector('#projectMeta').hidden, true, 'returning to the upload tab keeps profile details separate');
  const navToggle = w.document.querySelector('#auditMobileNavToggle');
  navToggle.click();
  assert.equal(w.document.querySelector('#auditDesktopShell').classList.contains('audit-nav-collapsed'), true, 'desktop navigation can be collapsed');
  navToggle.click();
  assert.equal(w.document.querySelector('#auditDesktopShell').classList.contains('audit-nav-collapsed'), false, 'desktop navigation can be restored');
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('the navigation is a click-open hierarchy with the requested worksheet placements and no favorites or recents menu', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  const nav = w.document.querySelector('.audit-product-nav');
  assert.ok(nav);
  assert.equal(nav.querySelector('[data-catalog-favorite]'), null, 'favorite shortcuts are absent from the navigation');
  assert.equal(nav.querySelector('.audit-product-section'), null, 'favorite and recent-workpaper sections are removed');
  assert.equal(nav.querySelector('.audit-tree-toolbar'), null, 'the separate divider/toolbar above workpapers is gone');
  assert.ok(nav.querySelector('[data-product-view="dashboard"]') && nav.querySelector('[data-product-view="ai"]'));
  assert.doesNotMatch(nav.textContent, /علاقه.?مندی|آخرین کاربرگ/);
  const root = nav.querySelector('[data-catalog-category="workpapers"]');
  const rootStyle=w.getComputedStyle(root.querySelector(':scope > summary'));
  assert.equal(rootStyle.fontWeight,'700','the top-level workpaper label uses the same bold weight as other menu entries');
  assert.ok(['12px','var(--audit-nav-body)'].includes(rootStyle.fontSize),'workpaper category labels use the shared responsive menu type scale');
  assert.ok(root.querySelector('.audit-top-nav-icon'),'workpapers have a dashboard-like icon tile');
  assert.equal(w.getComputedStyle(root.querySelector('.audit-top-nav-icon')).backgroundColor,'rgb(231, 242, 240)');
  for(const view of ['dashboard','files','ai']){
    const item=nav.querySelector(`[data-product-view="${view}"]`);
    assert.equal(w.getComputedStyle(item).fontWeight,'700',`${view} uses the same bold menu weight`);
    assert.ok(item.querySelector('.audit-top-nav-icon'),`${view} has the matching icon tile`);
    assert.equal(w.getComputedStyle(item.querySelector('.audit-top-nav-icon')).backgroundColor,'rgb(231, 242, 240)');
  }
  const general = nav.querySelector('[data-catalog-category="general"]');
  const expenses = nav.querySelector('[data-catalog-category="expenses"]');
  assert.ok(root && general && expenses, 'the new taxonomy replaces the previous top-level catalog');
  assert.equal(nav.querySelector('[data-catalog-category="financial-statements"]'), null, 'the financial-statement branch is removed from navigation');
  assert.equal(general.parentElement.closest('[data-catalog-category]'), root);
  assert.equal(expenses.parentElement.closest('[data-catalog-category]'), root);
  for(const branch of [root,general,expenses]){
    assert.ok(branch.querySelector(':scope > summary .audit-top-nav-icon'),'every expandable menu item uses the same icon tile');
    assert.equal(w.getComputedStyle(branch.querySelector(':scope > summary')).borderRadius,'8px','every menu item uses the same rounded shape');
  }
  assert.doesNotMatch(html,/\.audit-tree-category>summary:before/,'no category uses a one-off chevron marker');
  assert.ok(general.querySelector('[data-catalog-open="module:mainWorkpaper"]'), 'the existing main workpaper is now under general workpapers');
  const unavailableMain=general.querySelector('[data-catalog-open="module:mainWorkpaper"]');
  const aiItem=nav.querySelector('[data-product-view="ai"]');
  assert.equal(w.getComputedStyle(unavailableMain.querySelector('.audit-tree-copy b')).fontSize,w.getComputedStyle(aiItem).fontSize,'workpaper titles and AI use the same font size');
  assert.equal(w.getComputedStyle(unavailableMain.querySelector('.audit-tree-copy b')).fontFamily,w.getComputedStyle(aiItem).fontFamily,'workpaper titles and AI use the same font family');
  assert.equal(unavailableMain.disabled,true,'workpapers stay disabled before an Excel ledger is loaded');
  assert.equal(unavailableMain.querySelector('.audit-item-unavailable-note').textContent,'اکسل اسناد بارگذاری نشده');
  assert.equal(w.getComputedStyle(unavailableMain).opacity,'0.55','unavailable workpapers are visibly dimmed');
  assert.equal(root.open, false, 'the top level starts collapsed');
  root.querySelector(':scope > summary').click();
  assert.equal(root.open, true, 'the top level opens on click');
  assert.equal(general.open, false, 'nested branches start collapsed and are opened by user action');
  general.querySelector(':scope > summary').click();
  assert.equal(general.open, true, 'clicking a parent reveals its next level');
  const sampleItem=general.querySelector('[data-catalog-open="module:sample"]');
  const analysisItem=general.querySelector('[data-catalog-open="module:analysis"]');
  assert.ok(sampleItem, 'sampling is beneath general workpapers');
  assert.ok(analysisItem, 'account analysis is beneath general workpapers');
  assert.ok(sampleItem.querySelector('.audit-tree-item-icon'),'worksheet rows have the same colored icon tile');
  assert.equal(w.getComputedStyle(sampleItem.querySelector('b')).fontWeight,'700','worksheet labels are bold at first glance');
  assert.equal(w.getComputedStyle(general.querySelector(':scope > summary')).fontWeight,'700','nested menu branches use the same bold weight');
  assert.equal(w.getComputedStyle(root.querySelector(':scope > summary')).textAlign,'right','the workpapers top-level row is right-aligned');
  expenses.querySelector(':scope > summary').click();
  assert.ok(expenses.querySelector('[data-catalog-open="module:variance"]'), 'expense variance is beneath expense headings');
  assert.equal(nav.querySelector('[data-catalog-open^="statement:"]'), null, 'individual statement workpapers are no longer separate sidebar entries');
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('confirmed ledger workpapers stay enabled while the manager is showing its Excel upload stage', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`FULL_ROWS=[{'شماره سند':'1','شرح سند':'نمونه','بدهکار':25,'بستانکار':0}];ACCOUNT_ROWS=FULL_ROWS;ENTRY.phase='upload';`);
  w.sharedOpeningReady=()=>false;
  w.dispatchEvent(new w.Event('audit-import-confirmed'));
  await wait(30);
  const main=w.document.querySelector('.audit-product-nav [data-catalog-open="module:mainWorkpaper"]');
  assert.ok(main);
  assert.equal(main.disabled,true,'the worksheet stays locked until the opening data is confirmed');
  w.sharedOpeningReady=()=>true;
  w.dispatchEvent(new w.Event('audit-import-confirmed'));
  await wait(30);
  const refreshedMain=w.document.querySelector('.audit-product-nav [data-catalog-open="module:mainWorkpaper"]');
  assert.ok(refreshedMain);
  assert.equal(refreshedMain.disabled,false,'a validated/confirmed ledger remains usable even when the manager view keeps ENTRY.phase at upload');
  refreshedMain.click();
  await waitFor(()=>w.eval('CUR_MODULE')==='mainWorkpaper','the enabled worksheet opens its actual module');
  assert.equal(w.eval('CUR_MODULE'),'mainWorkpaper','the enabled worksheet opens its actual module');
  assert.equal(errors.length,0,errors.join('\n'));
});

test('entering a module on a large ledger skips navigation wait previews while internal module work remains separate', async t => {
  const {dom,window:w,errors}=boot();t.after(()=>w.close());await login(w);
  const rows=Array.from({length:1601},(_,i)=>({'کد حساب کل':'61','عنوان حساب کل':'هزینه‌های اداری','کد حساب معین':'6101','عنوان حساب معین':'حقوق','شماره سند':String(i+1),'شماره ردیف':'1','تاریخ':'۱۴۰۴/۰۱/۰۲','نوع سند':'عمومی','شرح سند':'نمونه','شرح ردیف':'نمونه','بدهکار':100,'بستانکار':0}));
  Object.defineProperty(w,'innerWidth',{value:390,configurable:true});
  w.eval(`FULL_ROWS=${JSON.stringify(rows)};ACCOUNT_ROWS=FULL_ROWS;currentHeaders=Object.keys(FULL_ROWS[0]);ENTRY.phase='ready';window.sharedOpeningReady=()=>true;`);
  w.dispatchEvent(new w.Event('audit-import-confirmed'));await wait(40);
  const sample=w.document.querySelector('.audit-product-nav [data-catalog-open="module:sample"]');assert.ok(sample&&!sample.disabled,'the sampling module is available from the product navigation');
  w.document.querySelector('#auditMobileNavToggle').click();assert.ok(w.document.querySelector('#auditDesktopShell').classList.contains('audit-nav-open'));
  sample.click();assert.equal(w.document.querySelector('#auditDesktopShell').classList.contains('audit-nav-open'),false,'the drawer closes without covering the destination');
  await waitFor(()=>w.eval('CUR_MODULE')==='sample','the selected module opens after the mobile drawer closes');
  assert.equal(w.document.querySelector('#auditBusyOverlay')?.hidden??true,true,'large-ledger module entry does not blur the page or show a wait card');
  assert.equal(errors.length,0,errors.join('\\n'));
});

test('mobile navigation skips the loading preview when the destination opens within two seconds', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  Object.defineProperty(w,'innerWidth',{value:390,configurable:true});
  const filesIcon=w.document.querySelector('.audit-product-nav [data-product-view="files"] .audit-icon-upload');
  const workpaperIcon=w.document.querySelector('.audit-product-nav [data-catalog-category="workpapers"] .audit-icon-workpaper');
  assert.ok(filesIcon,'file intake has its own upload symbol');
  assert.ok(workpaperIcon,'workpapers use a distinct stacked-sheet symbol');
  w.document.querySelector('#auditMobileNavToggle').click();
  assert.ok(w.document.querySelector('#auditDesktopShell').classList.contains('audit-nav-open'));
  w.document.querySelector('.audit-product-nav [data-product-view="ai"]').click();
  assert.equal(w.document.querySelector('#auditDesktopShell').classList.contains('audit-nav-open'),false,'the drawer starts closing immediately on selection');
  assert.equal(w.document.querySelector('#auditNavigationLoading'),null,'the loading preview waits until the drawer transition has finished');
  await wait(235);
  assert.equal(w.document.querySelector('#auditNavigationLoading'),null,'a brief drawer transition does not show a loading page');
  assert.equal(w.document.querySelector('#auditBusyOverlay').hidden,true,'navigation shorter than two seconds leaves the page unobscured');
  await wait(110);
  assert.equal(w.document.querySelector('#auditAIWorkspace').hidden,false,'the selected destination opens without an unnecessary loading overlay');
  await wait(260);
  assert.equal(w.document.querySelector('#auditBusyOverlay').hidden,true,'the fast navigation does not flash a delayed loading screen');
  assert.equal(errors.length,0,errors.join('\\n'));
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
  const categoryId = w.HesabrasiWorkpaperRegistry.registerCategory({id:'dev-category:cash-confirmations',title:'تأییدیه‌های نقد',parentId:'general'});
  w.HesabrasiWorkpaperRegistry.registerWorkpaper({id:'dev-workpaper:cash-confirmation',title:'کاربرگ تأییدیه بانک',code:'CASH-CNF-01',categoryId,moduleId:'sample'});
  const search = w.document.querySelector('[data-catalog-search]');
  const generalBranch = w.document.querySelector('[data-catalog-category="general"]');
  generalBranch.open = false; await wait(15);
  search.value = 'CASH-CNF-01'; search.dispatchEvent(new w.Event('input', { bubbles: true }));
  const item = w.document.querySelector('.audit-product-tree .audit-tree-item:not([hidden]) .audit-tree-open[data-catalog-search-text*="cash-cnf-01"]');
  assert.ok(item, 'the developer-defined workpaper is discoverable by its stable code');
  assert.ok(generalBranch.open, 'search opens the path to the matching result');
  assert.ok(item.title.includes('تأییدیه‌های نقد'), 'the workpaper exposes its taxonomy path');
  search.value = ''; search.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(15);
  assert.equal(generalBranch.open, false, 'clearing search restores the previously collapsed taxonomy tree');
  assert.equal(w.HesabrasiWorkpaperRegistry.list().find(item => item.id === 'dev-workpaper:cash-confirmation').categoryId, categoryId);
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('the main statements use pre-close income, post-temporary-close position balances, and derive profit when no close voucher exists', async t => {
  const { window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  const fixture = [
    ['10','موجودی نقد','1','بانک','120','0','1'],
    ['20','پرداختنی‌های تجاری و سایر پرداختنی‌ها','1','پرداختنی','0','40','2'],
    ['30','سود انباشته','1','سود انباشته','0','20','3'],
    ['40','فروش','1','فروش','0','100','4'],
    ['50','هزینه‌های فروش، اداری و عمومی','1','هزینه اداری','40','0','5'],
  ];
  const closing = [
    ['40','فروش','1','فروش','100','0','99'],
    ['30','سود انباشته','1','سود انباشته','0','100','99'],
    ['30','سود انباشته','1','سود انباشته','40','0','99'],
    ['50','هزینه‌های فروش، اداری و عمومی','1','هزینه اداری','0','40','99'],
  ];
  const makeRows = values => values.map(([major,title,minor,minorTitle,debit,credit,doc]) => ({
    'شماره سند':doc,'نوع سند':'سند جاری','کد حساب کل':major,'عنوان حساب کل':title,
    'کد حساب معین':minor,'عنوان حساب معین':minorTitle,'بدهکار':debit,'بستانکار':credit,
  }));
  const destinations={'10':'A-70|1|5','20':'A-71|2|0','30':'A-71|0|7','40':'A-72|0|0','50':'A-72|0|2'};
  async function loadLedger(values,closingDecisions=[]){
    await w.eval(`FULL_ROWS=ACCOUNT_ROWS=${JSON.stringify(makeRows(values))};CLOSING_REVIEW={source:FULL_ROWS,decisions:new Map(${JSON.stringify(closingDecisions)}),suggestions:new Map()};renderAccountStep(FULL_ROWS);ENTRY.phase='ready';CUR_MODULE='home';renderModuleHome();paint();gotoModule('mainWorkpaper')`);
    await waitFor(()=>!!w.HesabrasiMainWorkpaper?.getSnapshot()?.accounts?.length,'main-workpaper accounts load');
    let snapshot=w.HesabrasiMainWorkpaper.getSnapshot();
    if(!snapshot.mappingDone){
      for(const account of snapshot.accounts){
        const select=w.document.querySelector('#mwMapDestination');assert.ok(select,`mapping selector exists for ${account.code}`);
        select.value=destinations[account.code];select.dispatchEvent(new w.Event('change',{bubbles:true}));
        w.document.querySelector('#mwMapSave').click();
      }
      const finish=w.document.querySelector('#mwMapFinish');assert.ok(finish&&!finish.disabled,'all statements can be mapped in the test fixture');finish.click();
      await waitFor(()=>w.HesabrasiMainWorkpaper.getSnapshot()?.mappingDone===true,'main-workpaper mapping finishes');
    }
  }
  const shownRows=view=>{
    w.HesabrasiMainWorkpaper.open(view);
    return [...w.document.querySelectorAll('#mwPreview tr[data-mw-row]')].map(row=>({id:row.dataset.mwRow,amount:row.dataset.mwAmount}));
  };
  const rowAmount=(rows,id)=>rows.find(row=>row.id===id)?.amount;
  await loadLedger(fixture);
  const beforeBalance=shownRows('A-71'),beforeIncome=shownRows('A-72');
  assert.equal(rowAmount(beforeBalance,'current-year-profit'),'60','without a closing voucher, current-year profit is derived and carried into equity');
  assert.equal(rowAmount(beforeIncome,'A-72|0|0'),'100','income remains presented before temporary closing');
  assert.equal(rowAmount(beforeIncome,'A-72|0|2'),'-40','expenses remain presented before temporary closing');
  await loadLedger([...fixture,...closing],[['99','temporary']]);
  const afterBalance=shownRows('A-71'),afterIncome=shownRows('A-72');
  assert.equal(rowAmount(afterBalance,'A-71|0|7'),'80','retained earnings reflects the selected temporary closing voucher');
  assert.equal(rowAmount(afterBalance,'current-year-profit'),undefined,'already-posted closing profit is not duplicated virtually');
  assert.equal(rowAmount(afterIncome,'A-72|0|0'),'100','income statement continues to use pre-closing balances');
  assert.equal(rowAmount(afterIncome,'A-72|0|2'),'-40','expense statement continues to use pre-closing balances');
  assert.deepEqual(errors, []);
});

test('the main workpaper keeps its real mapping workflow and remains directly accessible from general workpapers', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await wait(300);
  await login(w);
  const rows = [
    { 'کد حساب کل': '110', 'عنوان حساب کل': 'موجودی نقد', 'کد حساب معین': '1101', 'عنوان حساب معین': 'بانک', 'بدهکار': '100', 'بستانکار': '0', 'شرح ردیف': '', 'شرح سند': '', 'تاریخ': '1404/01/02' },
    { 'کد حساب کل': '210', 'عنوان حساب کل': 'پرداختنی‌های تجاری و سایر پرداختنی‌ها', 'کد حساب معین': '2101', 'عنوان حساب معین': 'پرداختنی', 'بدهکار': '0', 'بستانکار': '100', 'شرح ردیف': '', 'شرح سند': '', 'تاریخ': '1404/01/02' }
  ];
  await w.eval(`FULL_ROWS=${JSON.stringify(rows)};ACCOUNT_ROWS=FULL_ROWS;currentHeaders=Object.keys(FULL_ROWS[0]);currentRows=FULL_ROWS.map(row=>Object.values(row));renderAccountStep(FULL_ROWS);ENTRY.phase='ready';CUR_MODULE='home';renderModuleHome();paint();window.sharedOpeningRestoreImport({mappingSettings:{standard:[]},lastOpeningNumbers:null});gotoModule('mainWorkpaper')`);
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
  await waitFor(()=>w.HesabrasiMainWorkpaper.getSnapshot()?.mappingDone===true,'the main-workpaper mapping confirmation finishes');
  const linkedBeforeSourceRefresh=w.HesabrasiMainWorkpaper.getSnapshot();
  assert.equal(linkedBeforeSourceRefresh.mappingDone,true,'confirmed account links complete the mapping stage');
  assert.ok(linkedBeforeSourceRefresh.accounts.every(account=>account.destination),'every account destination is recorded after confirmation');
  assert.ok([...Array(w.localStorage.length)].some((_,index)=>w.localStorage.key(index)?.startsWith('hesabrasi.main-workpaper.account-links.v1:')),'the confirmed mappings are stored locally for this case');
  w.eval('ACCOUNT_ROWS=ACCOUNT_ROWS.slice()');
  const linkedAfterSourceRefresh=w.HesabrasiMainWorkpaper.getSnapshot();
  assert.equal(linkedAfterSourceRefresh.mappingDone,true,'switching to a new ledger-row array for the same case restores the completed mapping');
  assert.deepEqual(linkedAfterSourceRefresh.accounts.map(account=>[account.code,account.destination]),linkedBeforeSourceRefresh.accounts.map(account=>[account.code,account.destination]),'the user does not have to reconnect accounts after moving between workflow stages');
  w.document.querySelector('.audit-product-nav [data-product-view="dashboard"]').click();
  await wait(30);
  const status=w.document.querySelector('.audit-case-status');
  assert.equal(status.querySelector('b').textContent,'فایل اکسل بارگذاری شده');
  assert.doesNotMatch(status.textContent,/دفتر آمادهٔ رسیدگی|اکسل اسناد بارگذاری نشده|بارگذاری کنید/,'the dashboard reports file inventory rather than generic readiness');
  assert.equal(status.querySelector('[data-product-view="files"]'),null,'the upload action is removed after successful file intake');
  const mainWorkpaperEntry=w.document.querySelector('.audit-product-nav [data-catalog-open="module:mainWorkpaper"]');
  assert.ok(mainWorkpaperEntry && !mainWorkpaperEntry.disabled, 'the existing main workpaper appears as an enabled general-workpaper leaf after setup');
  assert.equal(mainWorkpaperEntry.querySelector('.audit-item-unavailable-note'),null,'the unuploaded note is removed from worksheet rows after intake');
  mainWorkpaperEntry.click();
  await waitFor(()=>w.eval('CUR_MODULE')==='mainWorkpaper','the general-workpaper leaf opens the main workpaper');
  assert.equal(w.eval('CUR_MODULE'),'mainWorkpaper','selecting the general-workpaper leaf opens the real main workpaper module');
  const uploadAction=w.document.querySelector('.audit-product-nav [data-product-view="files"]');
  assert.ok(uploadAction,'the persistent navigation exposes the Excel upload item while a workpaper is active');
  uploadAction.click();
  await waitFor(()=>w.document.querySelector('#auditShellContent')?.dataset.activeView==='files','the Excel upload item opens the upload view');
  assert.ok(w.document.querySelector('#homePick'),'the upload form is visible after choosing Excel upload from the main workpaper');
  assert.equal(w.eval('CUR_MODULE'),'home','the upload view opens when selected from an active workpaper tab');
  assert.equal(w.document.querySelector('#homePick')!==null,true,'the upload controls render after switching away from the workpaper tab');
  [...w.document.querySelectorAll('.audit-doc-tab')].find(tab=>tab.dataset.auditTab==='mainWorkpaper')?.querySelector('[data-audit-open-tab]')?.click();
  await waitFor(()=>w.eval('CUR_MODULE')==='mainWorkpaper','restoring the main-workpaper tab completes');
  assert.equal(w.eval('CUR_MODULE'),'mainWorkpaper','the active module can be restored after visiting Excel upload');
  await wait(100);
  const sheetPreview=w.document.querySelector('#mainWorkpaperModule #mwPreview'),sheetNav=w.document.querySelector('#mainWorkpaperModule .mw-nav-wrap');
  assert.ok(sheetPreview&&sheetNav,'the main-workpaper selector is mounted with the rendered preview');
  assert.equal(w.document.querySelector('.mw-layout-settings'),null,'the manual sizing settings panel has been removed');
  assert.ok(sheetPreview.querySelector('.mw-row-resize'),'users can still adjust row heights directly with the worksheet row handles');
  assert.ok(sheetPreview.querySelector('.mw-column-handle'),'users can still adjust column widths directly with the worksheet column handles');
  assert.ok(sheetPreview.compareDocumentPosition(sheetNav)&w.Node.DOCUMENT_POSITION_FOLLOWING,'the horizontal selector is placed immediately after the preview');
  const horizontalNav=sheetNav.querySelector('.mw-nav');
  assert.equal(horizontalNav.getAttribute('aria-label'),'انتخاب کاربرگ؛ نوار افقی قابل پیمایش');
  assert.ok(horizontalNav.querySelectorAll('[data-mw-view]').length>=6,'financial statements and ledger workpapers appear as selectable rail items');
  assert.equal(sheetNav.querySelector('[data-mw-scroll="left"]').hidden,false,'the left scroll control remains visible');
  assert.equal(sheetNav.querySelector('[data-mw-scroll="right"]').hidden,false,'the right scroll control remains visible');
  assert.equal(w.document.querySelector('.audit-mw-tree'),null,'workpaper selection is no longer moved into a separate vertical tree');
  const shellViewport=w.document.querySelector('#auditShellContent');shellViewport.scrollTop=137;let outerScrollByCalls=0;w.scrollBy=()=>{outerScrollByCalls++;};
  const anotherWorkpaper=[...horizontalNav.querySelectorAll('[data-mw-view]')].find(button=>!button.hasAttribute('aria-current'));
  assert.ok(anotherWorkpaper,'another workpaper is available to select');anotherWorkpaper.click();
  assert.equal(shellViewport.scrollTop,137,'changing the selected workpaper preserves the app scroll position');
  assert.equal(outerScrollByCalls,0,'changing the selected workpaper does not scroll the outer page');
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('theme selection persists globally and printed workpapers retain white A4 page rules', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  const loginToggle=w.document.querySelector('#loginThemeToggle');
  assert.ok(loginToggle,'the login screen exposes a theme switch before authentication');
  loginToggle.click();
  const loginTheme=w.document.documentElement.getAttribute('data-theme');
  assert.ok(['dark','light'].includes(loginTheme),'the login switch changes the root theme immediately');
  assert.equal(w.localStorage.getItem('audit-theme'),loginTheme,'the login theme choice persists');
  loginToggle.click();
  assert.notEqual(w.document.documentElement.getAttribute('data-theme'),loginTheme,'the login switch toggles back on a second click');
  await login(w);
  const button = w.document.querySelector('#themeBtn');
  assert.ok(button);
  const shellStyle=w.document.querySelector('#audit-unified-design-system')?.textContent||'';
  const redesignedStyle=w.document.querySelector('#audit-redesign-shell-style')?.textContent||'';
  assert.match(shellStyle,/audit-nav-open #auditModuleNav\{[^}]*backdrop-filter:blur\(18px\)/,'the mobile menu pane is translucent and blurs the page behind it');
  assert.match(shellStyle,/audit-nav-open #auditNavBackdrop\{[^}]*backdrop-filter:blur\(5px\)/,'the open-menu scrim blurs without hiding the underlying page');
  assert.match(shellStyle,/audit-nav-open #auditModuleNav\{[^}]*top:0!important;bottom:0!important;height:100dvh/,'the mobile navigation fills the full viewport height');
  assert.ok(redesignedStyle.length>0,'the redesigned shell theme is mounted after login');
  assert.match(html,/--audit-nav-caption:clamp\(9px,2\.45vw,10px\);--audit-nav-body:clamp\(11px,3vw,12px\);--audit-nav-heading:clamp\(12px,3\.3vw,14px\)/,'navigation uses an ordered responsive font scale for captions, items and headings');
  assert.match(html,/--bg:#000;--panel:#080808;--ink:#f5f5f5/,'the night theme uses a true-black application background with high-contrast text');
  assert.match(html,/\.sample-paper-box,\.sheet,\.audit-template,\.wp-paper,\.report-paper[^{]*\{[^}]*background:#fff!important/,'workpaper preview pages are locked to white in night theme');
  assert.match(html,/function sampleFitPreviewToWidth\(canvas\)[\s\S]*?canvas\.style\.zoom=/,'the completed sampling preview scales down to fit its desktop workspace');
  assert.match(html,/#sheetViews \.sheetwrap>\.btnrow\.no-print\{[^}]*flex-wrap:wrap/,'sampling controls wrap instead of overflowing the worksheet area');
  assert.doesNotMatch(html,/xfer-opt|xfer-chk|انتقال‌مانده‌ها و اسناد تسویه\/بستن حساب از جامعه نمونه‌گیری/,'automatic transfer and closing-document exclusion is removed from sampling settings');
  assert.match(html,/.audit-busy-overlay\{[^}]*backdrop-filter:blur\(7px\)/,'shared busy feedback blurs the whole application while work is running');
  assert.ok(shellStyle.includes('body.audit-shell-active #auditDesktopShell #auditModuleNav :is(.audit-product-dashboard,.audit-nav-shortcut,.audit-tree-open){box-sizing:border-box;min-height:34px'),'workpaper, dashboard and menu entries share consistent geometry');
  assert.ok(shellStyle.includes('var(--accent)!important}'),'menu item colors use the shared theme accent instead of a hard-coded blue');
  assert.equal(button.closest('.audit-nav-brand')!==null,true,'the theme switch is a separate control in the menu header, above the navigation items');
  assert.match(html,/audit-nav-brand>span:last-child\{[^}]*gap:6px/,'the brand name and workspace caption have clear vertical separation');
  assert.equal(button.closest('.audit-product-nav'),null,'the theme switch is not one of the menu items');
  assert.equal(w.document.querySelector('#auditHeaderTools #themeBtn'),null,'the theme switch is removed from the top toolbar');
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

test('ledger period detection silently proposes Jalali year and fiscal year end from the latest date-column entry', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`SHEET_CFG.year='';SHEET_CFG.periodEnd='';auditCurrentImportFile={name:'Ledger 1404-06-30.xlsx'};currentHeaders=['شماره سند','تاریخ سند'];FULL_ROWS=[{'شماره سند':'1','تاریخ سند':'۱۴۰۴/۰۱/۰۲'},{'شماره سند':'2','تاریخ سند':'2025-09-21'},{'شماره سند':'3','تاریخ سند':'2026-03-19'}];ACCOUNT_ROWS=FULL_ROWS;`);
  const detected = w.HesabrasiCaseMetadata.detect();
  assert.equal(detected.ok, true);
  assert.equal(detected.count, 3, 'Persian Jalali and Gregorian dates are both parsed, including the latest Esfand document');
  assert.equal(detected.periodEnd, '1404/12/29', 'the suggestion is the end of the latest document year, not its exact posting date');
  assert.equal(w.eval('SHEET_CFG.periodEnd'), '1404/12/29', 'the fiscal period end is automatically set to Esfand 29');
  assert.equal(w.eval('SHEET_CFG.year'), '1404', 'detected year is proposed only when the user has not entered one');
  assert.equal(w.document.querySelector('#metaPeriodEnd').value, '1404/12/29', 'the period-end field is silently populated with the fiscal-year end');
  assert.equal(w.document.querySelector('#metaDateDetection'), null, 'the automatic calculation is not announced to the user');
  assert.equal(w.document.querySelector('#metaFileStatus'), null, 'no date-detection status messages are displayed');
  w.eval(`currentHeaders=['تاریخ سند'];FULL_ROWS=[{'تاریخ سند':'۱۴۰۴/۰۶/۱۵'}];SHEET_CFG.year='';SHEET_CFG.periodEnd='';`);
  assert.equal(w.HesabrasiCaseMetadata.detect().periodEnd,'1404/06/31','period end is the last day of the latest Jalali month, not always Esfand');
  w.eval(`currentHeaders=['تاریخ سند'];FULL_ROWS=[{'تاریخ سند':'۱۴۰۴/۰۷/۱۵'}];SHEET_CFG.year='';SHEET_CFG.periodEnd='';`);
  assert.equal(w.HesabrasiCaseMetadata.detect().periodEnd,'1404/07/30','the end of a Jalali month after month six has 30 days');
  w.eval(`currentHeaders=['تاریخ سند'];FULL_ROWS=[{'تاریخ سند':'۱۴۰۳/۱۲/۲۰'}];SHEET_CFG.year='';SHEET_CFG.periodEnd='';`);
  assert.equal(w.HesabrasiCaseMetadata.detect().periodEnd,'1403/12/30','leap Jalali Esfand ends on day 30');
  w.eval(`currentHeaders=['تاریخ سند'];FULL_ROWS=[{'تاریخ سند':'۱۴۰۴/۱۲/۲۰'}];SHEET_CFG.year='';SHEET_CFG.periodEnd='';`);
  assert.equal(w.HesabrasiCaseMetadata.detect().periodEnd,'1404/12/29','non-leap Jalali Esfand ends on day 29');
  w.eval(`currentHeaders=['تاریخ سند','تاریخ مدرک'];FULL_ROWS=[{'تاریخ سند':'۱۴۰۴/۰۱/۰۲','تاریخ مدرک':'۱۴۰۴/۰۱/۰۳'}]`);
  assert.equal(w.HesabrasiCaseMetadata.detect().reason, 'ambiguous-date-sources', 'two equally plausible date columns are not used for a silent suggestion');
  assert.equal(w.document.querySelector('#metaYear').value,'','an ambiguous new upload clears a stale automatically generated year');
  assert.equal(w.document.querySelector('#metaPeriodEnd').value,'','an ambiguous new upload clears a stale automatically generated period end');
  w.eval(`currentHeaders=['تاریخ سند'];FULL_ROWS=[{'تاریخ سند':'۱۴۰۵/۰۱/۰۱'}]`);
  w.HesabrasiCaseMetadata.detect();
  w.document.querySelector('#metaYear').value='1403';w.document.querySelector('#metaYear').dispatchEvent(new w.Event('input',{bubbles:true}));
  w.document.querySelector('#metaPeriodEnd').value='1403/12/29';w.document.querySelector('#metaPeriodEnd').dispatchEvent(new w.Event('input',{bubbles:true}));
  w.eval(`currentHeaders=['تاریخ سند'];FULL_ROWS=[{'تاریخ سند':'۱۴۰۶/۰۱/۰۱'}]`);
  w.HesabrasiCaseMetadata.detect();
  assert.equal(w.eval('SHEET_CFG.year'),'1403','a manually edited fiscal year is not overwritten by a later upload');
  assert.equal(w.eval('SHEET_CFG.periodEnd'),'1403/12/29','a manually edited period end is not overwritten by a later upload');
  assert.equal(errors.length, 0, errors.join('\n'));
});

test('manual sampling selection chooses a whole voucher and sample columns fit their cell contents automatically', async t => {
  const { dom, window: w } = boot();
  t.after(() => w.close());
  await wait(350);
  const groupedCount = w.eval(`(() => {
    const rows = [
      {'شماره سند':'۵۰','تاریخ':'۱۴۰۴/۰۱/۰۱','نوع سند':'عمومی','شرح سند':'پرداخت','شماره ردیف':'۱'},
      {'شماره سند':'۵۰','تاریخ':'۱۴۰۴/۰۱/۰۱','نوع سند':'عمومی','شرح سند':'پرداخت','شماره ردیف':'۲'},
      {'شماره سند':'۵۰','تاریخ':'۱۴۰۴/۰۱/۰۲','نوع سند':'عمومی','شرح سند':'پرداخت دیگر','شماره ردیف':'۱'}
    ];
    const item = {rawRows: rows, w: {}};
    return sampleManualDocumentRows(item, rows[0], 0).length;
  })()`);
  assert.equal(groupedCount, 2, 'manual selection groups all lines of the same voucher, not a same-number document on another date');
  const widths=w.eval(`(()=>{
    const m=sampleBasePrintMetrics(),labels=['ردیف','سند','تاریخ','شرح','طرف حساب','عطف','بدهکار','بستانکار'];
    const make=(description,counterparty)=>{const source=document.createElement('div');source.innerHTML='<table class=\"main\"><colgroup>'+Array.from({length:18},()=>'<col>').join('')+'</colgroup><thead><tr class=\"cols\">'+labels.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody><tr class=\"item\">'+['۱','۵۰','۱۴۰۴/۰۱/۰۱',description,counterparty,'','۱۰۰','۰',...Array(10).fill('')].map(x=>'<td>'+x+'</td>').join('')+'</tr></tbody></table>';return sampleAutoColumnVector(source,m);};
    const short=make('خرید','فروشنده'),long=make('شرح '.repeat(80),'طرف حساب '.repeat(70));return {m,short,long};
  })()`);
  assert.ok(widths.long[3]>widths.short[3], 'description width increases as the displayed description grows');
  assert.ok(widths.long[4]>widths.short[4], 'counterparty width increases as displayed account names grow');
  for(const vector of [widths.short,widths.long])assert.ok(Math.abs(vector.reduce((a,b)=>a+b,0)-widths.m.table)<0.01,'automatic widths fit the printable table exactly');
  assert.match(html,/data-col-resize=/);
  assert.doesNotMatch(html,/col-resize-guide|col-resize-tooltip|sampleColumnToolsHTML/);
  assert.match(html,/data-sample-columns-reset=/,'a dedicated per-worksheet reset-width button is available when manual sizing is active');
  assert.ok(html.includes('بازگشت همه ستون‌ها به پیش‌فرض'),'the global reset label clearly identifies the changed columns');
  assert.ok(html.includes('بازگشت به پیش‌فرض ستون‌ها'),'the per-sheet reset label identifies columns explicitly');
  const resetResult=w.eval(`(()=>{SHEET_OUT=[{w:{_manualCols:{landscape:[10]}}}];SHEET_CFG.orientation='landscape';let redraws=0;drawSheets=()=>redraws++;sampleResetWorksheetColumns(0);return {manual:SHEET_OUT[0].w._manualCols,redraws};})()`);
  assert.deepEqual(JSON.parse(JSON.stringify(resetResult)),{manual:{},redraws:1},'reset removes the manual override and restores automatic sizing');
  assert.match(html,/گردش حساب و انتخاب دستی اسناد/);
});

test('sampling offers one global reset that restores every manually resized sheet to automatic defaults', async t => {
  const { dom, window: w } = boot();
  t.after(() => w.close());
  await wait(100);
  assert.match(html, /id="sampleResetAllColumns"/, 'the preview heading exposes a dedicated reset-all button');
  const result = w.eval(`(()=>{
    const button=document.createElement('button');button.id='sampleResetAllColumns';button.disabled=true;document.body.append(button);
    SHEET_OUT=[{w:{_manualCols:{landscape:Array(9).fill(20),portrait:Array(9).fill(18)}}},{w:{_manualCols:{landscape:Array(9).fill(16)}}}];
    let redraws=0;drawSheets=()=>{redraws++;sampleSyncAllColumnResetButton();};
    sampleSyncAllColumnResetButton();const enabledBefore=!button.disabled;
    sampleResetAllWorksheetColumns();
    return {enabledBefore,disabledAfter:button.disabled,manual:SHEET_OUT.map(item=>item.w._manualCols),redraws};
  })()`);
  assert.deepEqual(JSON.parse(JSON.stringify(result)),{enabledBefore:true,disabledAfter:true,manual:[{},{}],redraws:1},'one action removes manual widths for all worksheets and orientations');
});

test('manual document selection in the ledger adds every row of the voucher to the sample', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`
    ACCOUNT_LEVELS=[{code:'کد حساب کل',title:'عنوان حساب کل',label:'کل'}];
    const account={levelIdx:0,keyPath:['10|حساب آزمایشی'],key:'10|حساب آزمایشی',code:'10',title:'حساب آزمایشی',pathLabel:'حساب آزمایشی'};
    ACCOUNT_ROWS=[
      {'کد حساب کل':'10','عنوان حساب کل':'حساب آزمایشی','شماره سند':'50','شماره ردیف':'1','تاریخ':'1404/01/01','نوع سند':'عمومی','شرح سند':'خرید','شرح ردیف':'قلم اول','بدهکار':10,'بستانکار':0},
      {'کد حساب کل':'10','عنوان حساب کل':'حساب آزمایشی','شماره سند':'50','شماره ردیف':'2','تاریخ':'1404/01/01','نوع سند':'عمومی','شرح سند':'خرید','شرح ردیف':'قلم دوم','بدهکار':20,'بستانکار':0},
      {'کد حساب کل':'10','عنوان حساب کل':'حساب آزمایشی','شماره سند':'50','شماره ردیف':'1','تاریخ':'1404/01/02','نوع سند':'عمومی','شرح سند':'خرید دیگر','شرح ردیف':'سند مستقل','بدهکار':30,'بستانکار':0}
    ];
    FULL_ROWS=ACCOUNT_ROWS;WORKSHEET_ACCOUNTS=[account];SHEET_OUT=[];SAMP_CFG={m:'top',base:'d',tmode:'p',xfer:false};SAMP_TARGET='100';
    ensureRawPreviews();renderOutputStep();
  `);
  const launch=w.document.querySelector('[data-open-sample-ledger]');
  assert.match(launch.textContent,/انتخاب دستی اسناد/);
  launch.click();
  assert.match(w.document.querySelector('#sampleLedgerTitle').textContent,/انتخاب دستی اسناد از گردش حساب/);
  const first=w.document.querySelector('#sampleLedgerModal [data-manual-sample="0"]');
  first.checked=true;first.dispatchEvent(new w.Event('change',{bubbles:true}));
  assert.equal(w.eval("SHEET_OUT[0].manualSelectedRows.length"),2,'selecting a voucher adds both of its ledger lines but not a same-number voucher on a different date');
  assert.equal(w.document.querySelectorAll('#sampleLedgerModal [data-manual-sample]:checked').length,2);
  assert.equal(errors.length,0,errors.join('\\n'));
});

test('sampling account picker is hierarchical and its live preview shares the same page', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  await w.eval(`ACCOUNT_ROWS=[
    {'کد حساب کل':'10','عنوان حساب کل':'دارایی','کد حساب معین':'101','عنوان حساب معین':'بانک','بدهکار':100,'بستانکار':0,'نوع سند':'عمومی','شماره سند':'1','تاریخ':'1404/01/01','شرح سند':'','شرح ردیف':'رویداد'},
    {'کد حساب کل':'10','عنوان حساب کل':'دارایی','کد حساب معین':'102','عنوان حساب معین':'صندوق','بدهکار':50,'بستانکار':0,'نوع سند':'عمومی','شماره سند':'2','تاریخ':'1404/01/02','شرح سند':'','شرح ردیف':'رویداد'}
  ];FULL_ROWS=ACCOUNT_ROWS;renderAccountStep(ACCOUNT_ROWS);document.querySelector('#outputArea').replaceChildren();document.querySelector('#accountArea').replaceChildren();document.dispatchEvent(new CustomEvent('audit-product-view-switch',{detail:{view:'core'}}));gotoModule('sample','4')`);
  assert.equal(w.document.querySelectorAll('.stage[data-stage="5"]').length, 0);
  assert.equal(w.document.querySelector('#accountArea').closest('.stage'), w.document.querySelector('#outputArea').closest('.stage'));
  assert.equal(w.document.querySelector('.wrap').hidden,false,'opening the sampling module exposes the core application wrapper');
  assert.ok(w.document.querySelector('.stage[data-stage="4"].active'),'the account-and-preview stage is the active stage in the module shell');
  assert.equal(w.eval('MODULE_STEPS.sample.length'), 1);
  assert.ok(w.eval("MODULE_STEPS.sample.some(step=>step.n==='4'&&step.title.includes('انتخاب حساب، تنظیم نمونه‌گیری و پیش‌نمایش'))"));
  assert.ok(!w.eval("MODULE_STEPS.sample.some(step=>step.n==='5')"));
  assert.equal(w.document.querySelectorAll('#levelsHost .level-box').length, 0, 'sampling no longer presents fixed account-level boxes');
  assert.equal(w.document.querySelector('#levelsHost').children.length, 1, 'before opening the picker, sampling shows only the account-selection button in its action area');
  assert.equal(w.document.querySelector('#wsAccountsArea'), null, 'selected accounts are not duplicated above the preview');
  assert.ok(w.document.querySelector('#outputArea .sample-workbench-card'), 'account selection and preview are combined in one sampling workbench');
  assert.equal(w.document.querySelector('#outputArea .sample-empty-state'), null, 'the former blank/empty screen is removed');
  assert.ok(w.document.querySelector('#sampleOutputSettings'), 'sampling settings remain visible before an account is selected');
  assert.ok(w.document.querySelector('#sampleOutputSettings .m-sel')&&w.document.querySelector('#sampleOutputSettings .samp-val'), 'sampling method and target controls are available immediately');
  assert.ok(w.document.querySelector('#sampleOutputSettings .base')&&w.document.querySelector('#sampleOutputSettings .tmode')&&w.document.querySelector('#sampleOutputSettings [data-cfg="ctrl"]'), 'the original amount basis, target type, and control-column options are retained');
  assert.equal(w.document.querySelector('#sampleOutputSettings .xfer-opt'),null,'sampling no longer has an automatic transfer or settlement exclusion option');
  assert.equal(w.document.querySelector('#applyAllSamplesBtn').disabled,true,'applying samples is safely disabled until an account is selected');
  assert.ok(w.document.querySelector('#sampleOutputSettings .sample-no-account-preview .sampling-template'),'a data-free sample-workpaper mockup is shown instead of an empty preview');
  assert.ok(w.document.querySelector('#sampleOutputSettings .sample-no-account-preview .sampling-template table.main thead'),'the mockup shows the actual workpaper column/header structure');
  assert.equal(w.document.querySelectorAll('#sampleOutputSettings .sample-no-account-preview tr.item').length,0,'the illustrative mockup never fabricates account transactions');
  assert.equal(w.document.querySelector('#sampleOpenPicker').closest('.sample-workbench-card'), w.document.querySelector('#outputArea .sample-workbench-card'));
  w.document.querySelector('#sampleOpenPicker').click();
  await wait(250);
  const accountReminder=w.document.querySelector('#sampleAccountReminder');
  assert.ok(accountReminder?.classList.contains('is-visible'),'the sampling picker smoothly reminds the user when no account has been chosen');
  assert.equal(accountReminder.getAttribute('aria-hidden'),'false');
  assert.match(accountReminder.textContent,/هنوز حسابی انتخاب نکرده‌اید/);
  assert.match(accountReminder.textContent,/برای تهیه کاربرگ نمونه/);
  const search = w.document.querySelector('#sampleAcctSearch');
  search.value = 'دارایی';
  search.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(w.document.querySelectorAll('#modalTable tbody tr.modal-row').length, 1, 'search filters accounts at the current hierarchy level');
  search.value = '';
  search.dispatchEvent(new w.Event('input', { bubbles: true }));
  const parentRow = w.document.querySelector('#modalTable tbody tr.modal-row');
  parentRow.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.equal(w.eval('CURRENT_MODAL_LEVEL'), 0, 'single-click does not leave the current account list');
  assert.ok(w.document.querySelector('#acctModal.open'));
  parentRow.dispatchEvent(new w.MouseEvent('dblclick', { bubbles: true }));
  await wait(250);
  assert.equal(w.eval('CURRENT_MODAL_LEVEL'), 1, 'double-clicking a parent account opens the next hierarchy level');
  assert.equal(w.eval('SELECTED_BY_LEVEL[0]'), '10|دارایی');
  w.document.querySelector('#sampleAcctBack').click();
  await wait(250);
  assert.equal(w.eval('CURRENT_MODAL_LEVEL'), 0, 'the picker can return to the previous level');
  w.document.querySelector('#modalTable tbody tr.modal-row').dispatchEvent(new w.MouseEvent('dblclick', { bubbles: true }));
  await wait(250);
  const leaf = w.document.querySelector('#modalTable tbody tr.modal-row');
  const checkbox = leaf.querySelector('.wsCheck');
  checkbox.checked = true;
  checkbox.dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(180);
  assert.equal(w.eval('WORKSHEET_ACCOUNTS.length'), 1);
  assert.equal(w.document.querySelector('#sampleAccountReminder').getAttribute('aria-hidden'),'true','the reminder smoothly hides as soon as the first account is selected');
  assert.ok(!w.document.querySelector('#sampleAccountReminder').classList.contains('is-visible'));
  assert.ok(w.document.querySelector('#sampleOutputSettings'), 'preview and sampling controls update in place after account selection');
  assert.ok(w.document.querySelector('#sheetTabs'), 'selected accounts immediately produce preview tabs in the same workbench');
  assert.equal(w.eval('SHEET_OUT.length'),1,'selecting an account creates one preview model');
  assert.equal(w.document.querySelectorAll('#sheetViews .sheetwrap').length,1,'the selected account gets a workbook panel');
  assert.ok(w.document.querySelector('#sheetViews .sheetwrap:not(.hide) .sampling-template'),'the selected account preview is the active, visible sheet');
  assert.ok(w.document.querySelector('#sheetViews .sampling-template'),'the selected account renders the actual sampling workpaper');
  assert.ok(w.document.querySelector('#sheetViews .sampling-template tr.item'),'the real preview contains selected account ledger events');
  assert.equal(w.document.querySelector('#sampleOutputSettings .sample-no-account-preview'),null,'the illustrative mockup is replaced by the real account preview');
  assert.equal(w.document.querySelector('#applyAllSamplesBtn').disabled,false,'sample generation becomes available when an account is selected');
  assert.equal(w.document.querySelector('#sampleOutputSettings').closest('.sample-workbench-card'), w.document.querySelector('#sampleOpenPicker').closest('.sample-workbench-card'));
  assert.equal(w.document.querySelector('#sampleOutputSettings').closest('.stage'), w.document.querySelector('#accountArea').closest('.stage'));
  assert.equal(errors.length, 0, errors.join('\\n'));
});

test('dashboard names only the annual years still missing from the case', async t => {
  const { dom, window: w } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`SHEET_CFG.year='۱۴۰۴';SHARED_YEARS.prior={name:'prior.xlsx'};SHARED_YEARS.next=null;SHARED_YEARS.history=null;window.__missingYears=sharedYearMissingSummary();`);
  assert.match(w.__missingYears,/۱۴۰۲|1402/);
  assert.match(w.__missingYears,/۱۴۰۵|1405/);
  assert.doesNotMatch(w.__missingYears,/۱۴۰۳|1403/,'an already uploaded year is not called missing');
  w.eval(`SHARED_YEARS.history={name:'history.xlsx'};SHARED_YEARS.next={name:'next.xlsx'};window.__missingYears=sharedYearMissingSummary();`);
  assert.equal(w.__missingYears,'فایل سالانه‌ای برای بارگذاری باقی نمانده است.');
});

test('multi-sheet Excel picker previews the selected sheet with horizontally scrollable full-width columns', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`
    const book=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['عنوان','کد حساب','بدهکار'],['بانک','101',250]]),'خلاصه');
    const wideRows=[['شرح','کد','بدهکار','بستانکار','ستون پنجم'],['رویداد','101',100,0,'مقدار انتهایی']];
    for(let row=3;row<=25;row++)wideRows.push(['رویداد '+row,'10'+row,100,0,'مقدار '+row]);
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(wideRows),'دفتر اصلی');
    window.__previewBook=book;showSheetPicker(book);
  `);
  const previewTitle = w.document.querySelector('#auditSheetPreviewTitle');
  assert.ok(previewTitle.textContent.includes(w.document.querySelector('input[name="sheetpick"]:checked').value), 'the recommended sheet has an initial preview');
  const selected = [...w.document.querySelectorAll('input[name="sheetpick"]')].find(input => input.value === 'دفتر اصلی');
  assert.ok(selected);
  selected.checked = true;
  selected.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(previewTitle.textContent, 'پیش‌نمایش برگه: دفتر اصلی');
  const preview = w.document.querySelector('#auditSheetPreviewBody');
  assert.ok(preview.querySelector('.audit-sheet-preview-scroll[tabindex="0"]'), 'the preview is keyboard-focusable and scrollable');
  const headers = [...preview.querySelectorAll('thead th')].map(cell => cell.textContent.trim());
  assert.ok(headers.includes('ستون E'), 'the preview includes columns beyond the initial viewport');
  assert.ok(preview.textContent.includes('مقدار انتهایی'), 'the far-right cell content is visible in the preview');
  assert.equal(preview.querySelectorAll('tbody tr').length, 20, 'the sheet preview shows the first 20 rows, including the header row');
  assert.ok(preview.textContent.includes('مقدار 20'), 'the preview scrolls through the complete 20-row sample');
  assert.match(w.document.querySelector('#auditSheetPreviewMeta').textContent,/۲۰ ردیف نخست/);
  assert.match(html, /audit-sheet-preview-scroll\{[^}]*overflow:auto/);
  assert.equal(errors.length, 0, errors.join('\\n'));
});

test('annual Excel sheet selection also shows the clicked sheet preview below its list', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`
    const book=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['عنوان','مبلغ'],['خلاصه','۱']]),'خلاصه');
    const data=[['شرح','کد','بدهکار','بستانکار','ستون پنجم'],['رویداد','101',100,0,'مقدار انتهایی']];
    for(let row=3;row<=25;row++)data.push(['رویداد '+row,'10'+row,100,0,'مقدار '+row]);
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(data),'دفتر سال بعد');
    FULL_ROWS=[{'کد حساب کل':'10','عنوان حساب کل':'دارایی','بدهکار':1,'بستانکار':0}];ACCOUNT_ROWS=FULL_ROWS;
    SHARED_YEARS.source=FULL_ROWS;SHARED_YEARS.draft={role:'next',name:'next.xlsx',source:FULL_ROWS,status:'choose-sheet',names:book.SheetNames,sheetInfos:book.SheetNames.map(name=>({name,rowCount:25,score:0})),selectedSheet:'خلاصه',previewWb:book};
    ENTRY.phase='shared';CUR_MODULE='home';renderModuleHome();paint();
  `);
  assert.equal(w.document.querySelector('#sharedSheetPreviewTitle').textContent, 'پیش‌نمایش برگه: خلاصه');
  const chosen = w.document.querySelector('[name="shared-sheetpick"][value="دفتر سال بعد"]');
  assert.ok(chosen);
  chosen.checked = true;
  chosen.dispatchEvent(new w.Event('change', { bubbles: true }));
  const preview = w.document.querySelector('#sharedSheetPreviewBody');
  assert.equal(w.document.querySelector('#sharedSheetPreviewTitle').textContent, 'پیش‌نمایش برگه: دفتر سال بعد');
  assert.equal(w.eval('SHARED_YEARS.draft.selectedSheet'), 'دفتر سال بعد', 'clicking the annual sheet also marks it as the current choice');
  assert.ok([...preview.querySelectorAll('thead th')].some(cell => cell.textContent.includes('ستون E')));
  assert.ok(preview.textContent.includes('مقدار انتهایی'));
  assert.equal(preview.querySelectorAll('tbody tr').length, 20);
  assert.ok(w.document.querySelector('#sharedYearSheetConfirm'));
  assert.equal(errors.length, 0, errors.join('\\n'));
});

test('analysis account picker follows the same double-click hierarchy instead of fixed account-level boxes', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`ACCOUNT_ROWS=[
    {'کد حساب کل':'10','عنوان حساب کل':'دارایی','کد حساب معین':'101','عنوان حساب معین':'بانک','بدهکار':100,'بستانکار':0,'نوع سند':'عمومی','شماره سند':'1','تاریخ':'1404/01/01','شرح سند':'','شرح ردیف':'رویداد'},
    {'کد حساب کل':'10','عنوان حساب کل':'دارایی','کد حساب معین':'102','عنوان حساب معین':'صندوق','بدهکار':50,'بستانکار':0,'نوع سند':'عمومی','شماره سند':'2','تاریخ':'1404/01/02','شرح سند':'','شرح ردیف':'رویداد'}
  ];FULL_ROWS=ACCOUNT_ROWS;currentHeaders=Object.keys(ACCOUNT_ROWS[0]);renderAccountStep(FULL_ROWS);renderAnalysisAccounts();CUR_MODULE='analysis';CUR_STEP='a2';paint();`);
  assert.equal(w.document.querySelectorAll('#anaPickerLaunch .level-box').length, 0);
  w.document.querySelector('#anaOpenAccountPicker').click();
  assert.ok(w.document.querySelector('#anaAcctModal.open'), errors.join('\\n')||'account picker did not open');
  const anaSearch = w.document.querySelector('#anaAcctSearch');
  assert.ok(anaSearch);
  anaSearch.value = 'دارایی';
  anaSearch.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(w.document.querySelectorAll('#anaAcctModalRows tr.ana-account-pick').length, 1, 'analysis search filters accounts within the current branch');
  anaSearch.value = '';
  anaSearch.dispatchEvent(new w.Event('input', { bubbles: true }));
  const parentRow = w.document.querySelector('#anaAcctModalRows tr.ana-account-pick');
  parentRow.dispatchEvent(new w.MouseEvent('dblclick', { bubbles: true }));
  assert.equal(w.eval('ANA.modalLevel'), 1, 'double-clicking a parent opens its child accounts');
  const anaCheck = w.document.querySelector('#anaAcctModalRows .ana-account-check');
  anaCheck.checked = true;
  anaCheck.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(w.eval('ANA.accounts.length'), 1, 'a checkbox selects an account without navigating away');
  w.document.querySelector('#anaAcctBack').click();
  assert.equal(w.eval('ANA.modalLevel'), 0, 'back returns to the parent account list');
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
  await waitFor(()=>w.eval('CUR_MODULE')==='sample','sampling module navigation completes');
  assert.equal(w.eval('CUR_MODULE'), 'sample');
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 1);
  await w.eval("gotoModule('sample','4')");
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 1, 'a stage change stays inside the same module tab');
  assert.ok(w.document.querySelector('.audit-doc-tab.is-active').textContent.includes('نمونه‌گیری'));
  nav.querySelector('[data-shell-module="analysis"]').click();
  await waitFor(()=>w.eval('CUR_MODULE')==='analysis','analysis module navigation completes');
  assert.equal(w.eval('CUR_MODULE'), 'analysis');
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length, 2, 'a second real module creates one separate tab');
  [...w.document.querySelectorAll('.audit-doc-tab')].find(tab => tab.dataset.auditTab === 'sample').querySelector('[data-audit-open-tab]').click();
  await waitFor(()=>w.eval('CUR_MODULE')==='sample','restoring the sampling tab completes');
  assert.equal(w.eval('CUR_MODULE'), 'sample');
  assert.equal(w.eval('CUR_STEP'), '4', 'selecting a module tab restores its current internal stage');
  w.document.querySelector('[data-audit-close-tab="sample"]')?.click();
  await waitFor(()=>w.eval('CUR_MODULE')==='analysis','closing one of two tabs activates the remaining module');
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length,1);
  w.document.querySelector('[data-audit-close-tab="analysis"]')?.click();
  await waitFor(()=>w.eval('CUR_MODULE')==='home'&&w.document.querySelector('#auditShellContent')?.dataset.activeView==='dashboard','closing the final tab returns to dashboard');
  assert.equal(w.document.querySelectorAll('.audit-doc-tab').length,0,'the dashboard is the default when no global tabs remain');
  assert.equal(w.document.querySelector('#auditDashboard').hidden,false,'the dashboard content is visible after the final tab closes');
  assert.equal(errors.length, 0, errors.join('\n'));
});
