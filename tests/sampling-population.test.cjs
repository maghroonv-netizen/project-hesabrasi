const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'audit-google-auto-redesigned.html'), 'utf8');
function boot() {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error.message));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', url: 'https://hesabrasi.test/', pretendToBeVisual: true, virtualConsole,
    beforeParse(window) {
      window.scrollTo = () => {}; window.alert = () => {}; window.confirm = () => true;
      window.HTMLCanvasElement.prototype.getContext = () => ({ font: '', measureText: text => ({ width: String(text).length * 8 }), fillText: () => {}, clearRect: () => {} });
      window.HTMLDialogElement.prototype.showModal = function () { this.open = true; this.setAttribute('open', ''); };
      window.HTMLDialogElement.prototype.close = function () { this.open = false; this.removeAttribute('open'); this.dispatchEvent(new window.Event('close')); };
    }
  });
  return { dom, window: dom.window, errors };
}
async function login(window) {
  await new Promise(resolve => setTimeout(resolve, 300));
  const form = window.document.querySelector('#auditLoginForm');
  form.elements.username.value = 'audit';
  form.requestSubmit();
}

test('short work skips the loading screen; long work keeps the requested generic copy beside its spinner and progress chart', async t => {
  const { dom, window: w } = boot();
  t.after(() => w.close());
  const quickToken = w.auditBusyStart('کار سریع', { progress: false });
  const overlay = w.document.querySelector('#auditBusyOverlay');
  assert.ok(overlay && overlay.hidden, 'short work starts without covering the page');
  await new Promise(resolve => setTimeout(resolve, 70));
  w.auditBusyFinish(quickToken);
  await new Promise(resolve => setTimeout(resolve, 2050));
  assert.equal(overlay.hidden, true, 'finishing before two seconds cancels the delayed loading screen');

  const token = w.auditBusyStart('آماده‌سازی کاربرگ', { progress: true, detail: 'در حال محاسبه' });
  assert.equal(overlay.hidden, true, 'the loading screen waits for the two-second threshold');
  await new Promise(resolve => setTimeout(resolve, 2050));
  assert.equal(overlay.hidden, false, 'work lasting beyond two seconds displays the wait state');
  assert.match(overlay.querySelector('.audit-busy-spinner').className, /audit-busy-spinner/);
  assert.equal(overlay.querySelector('.audit-busy-title').textContent,'لطفاً صبر کنید');
  assert.equal(overlay.querySelector('.audit-busy-detail').textContent,'سیستم در حال پردازش می باشد.');
  w.auditBusyUpdate(token, 47, 'تقریباً نیمه‌راه');
  assert.equal(overlay.querySelector('.audit-busy-progress-fill').style.width, '47%');
  assert.equal(overlay.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), '47');
  assert.equal(overlay.querySelector('.audit-busy-detail').textContent, 'سیستم در حال پردازش می باشد.','operation-specific progress text does not replace the requested message');
  assert.equal(overlay.querySelector('.audit-busy-progress-note'),null,'the progress card no longer shows an estimated time remaining');
  await new Promise(resolve => setTimeout(resolve, 250));
  assert.equal(overlay.querySelector('.audit-busy-progress-fill').style.width, '47%', 'the chart stays at the last measured value; no timer invents progress');
  w.auditBusyFinish(token);
  assert.equal(overlay.classList.contains('is-done'),false,'completion never replaces the spinner with a checkmark');
  assert.equal(overlay.querySelector('.audit-busy-detail').textContent,'سیستم در حال پردازش می باشد.','the wait copy remains unchanged until the overlay is hidden');
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(overlay.hidden, true,'a successful operation simply hides the wait screen when finished');

  const spinnerToken=w.auditBusyStart('عملیات عمومی طولانی', { progress: false });
  await new Promise(resolve => setTimeout(resolve, 2050));
  assert.equal(overlay.hidden,false,'long generic work still shows the shared wait screen');
  assert.equal(overlay.querySelector('.audit-busy-progress-wrap').hidden,true,'generic application waits use only the spinner, not a chart');
  assert.ok(overlay.querySelector('.audit-busy-spinner'));
  w.auditBusyFinish(spinnerToken);
  await new Promise(resolve => setTimeout(resolve, 450));
  assert.equal(overlay.hidden, true);
  const immediateToken=w.auditBusyStart('پردازش فایل اکسل',{progress:false,immediate:true,detail:'لطفاً منتظر بمانید؛ برنامه در حال پردازش است.'});
  assert.equal(overlay.hidden,false,'known synchronous processing can show the overlay before it blocks the event loop');
  assert.ok(overlay.querySelector('.audit-busy-spinner'));
  assert.equal(overlay.querySelector('.audit-busy-title').textContent,'لطفاً صبر کنید');
  assert.equal(overlay.querySelector('.audit-busy-detail').textContent,'سیستم در حال پردازش می باشد.');
  w.auditBusyFinish(immediateToken,{hideDelay:0});
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(overlay.hidden,true);
  assert.equal(w.getComputedStyle(overlay).display, 'none', 'the transparent overlay must not block clicks when idle');
});

test('every long Excel read gets the shared blurred spinner overlay without replacing the current page', async t => {
  const { dom, window: w } = boot();
  t.after(() => w.close());
  const originalPage=w.document.querySelector('#auditAuthGate')?.innerHTML;
  w.eval(`auditParseWorkbook=()=>{const overlay=document.querySelector('#auditBusyOverlay');window.__overlayVisibleAtParseStart=!overlay.hidden;window.__spinnerAtParseStart=!!overlay.querySelector('.audit-busy-spinner');const until=Date.now()+2100;while(Date.now()<until){};return {SheetNames:['اسناد'],Sheets:{اسناد:{}}};};`);
  const file=new w.File(['slow import'],'slow.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const reading=w.auditReadWorkbookFile(file);
  const workbook=await reading;
  await new Promise(resolve=>setTimeout(resolve,30));
  const overlay=w.document.querySelector('#auditBusyOverlay');
  assert.deepEqual(Array.from(workbook.SheetNames),['اسناد']);
  assert.equal(w.__overlayVisibleAtParseStart,true,'the blurred overlay is painted before synchronous Excel parsing can block the browser');
  assert.equal(w.__spinnerAtParseStart,true,'the long file read shows its rotating spinner during parsing');
  assert.equal(overlay.hidden,true,'the wait overlay disappears as soon as Excel parsing finishes');
  assert.equal(overlay.classList.contains('is-done'),false,'the overlay never flashes an early completion checkmark');
  assert.equal(w.document.querySelector('#auditAuthGate')?.innerHTML,originalPage,'the current screen remains visible beneath the blur while parsing');
});

test('sampling account selection keeps its wait overlay during large balance aggregation', async t => {
  const { dom, window: w } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`
    ACCOUNT_LEVELS=[{code:'کد حساب',title:'عنوان حساب'}];
    ACCOUNT_ROWS=Array.from({length:1600},(_,i)=>({'کد حساب':String(i+1),'عنوان حساب':'حساب '+(i+1),'بدهکار':i+1,'بستانکار':0,'نوع سند':'عمومی'}));
    WORKSHEET_ACCOUNTS=[];SORT_STATE={0:{col:'code',dir:1}};
  `);
  w.eval(`const originalComboAgg=comboAgg;window.__overlayAtAccountAggregation=false;comboAgg=function(...args){window.__overlayAtAccountAggregation=!!document.querySelector('#auditBusyOverlay:not([hidden])');return originalComboAgg.apply(this,args);};`);
  const preparing=w.eval('openAcctModal(0)');
  const overlay=w.document.querySelector('#auditBusyOverlay');
  assert.ok(overlay&&!overlay.hidden,'entering account selection inside sampling shows the wait overlay for large aggregation');
  assert.equal(overlay.querySelector('.audit-busy-title').textContent,'لطفاً صبر کنید');
  assert.equal(overlay.querySelector('.audit-busy-detail').textContent,'سیستم در حال پردازش می باشد.');
  await preparing;
  assert.equal(w.__overlayAtAccountAggregation,true,'the overlay appears before the expensive account aggregation begins');
  assert.ok(w.document.querySelector('#acctModal.open'), 'the account list opens after aggregation completes');
  assert.equal(w.document.querySelectorAll('#modalTable tbody tr.modal-row').length, 100);
});

test('whole-account raw previews show up to about thirty pages without truncating the sampling population', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`
    ACCOUNT_LEVELS=[{code:'کد حساب',title:'عنوان حساب'}];
    const account={levelIdx:0,keyPath:['100|حساب جامع'],key:'100|حساب جامع',code:'100',title:'حساب جامع',pathLabel:'حساب جامع'};
    const rows=Array.from({length:1200},(_,i)=>({
      'کد حساب':'100','عنوان حساب':'حساب جامع','شماره سند':String(i+1),'شماره ردیف':'1','تاریخ':'1404/01/01',
      'نوع سند':'عمومی','شرح سند':'سند '+(i+1),'شرح ردیف':'رویداد '+(i+1),'بدهکار':1,'بستانکار':0
    }));
    ACCOUNT_ROWS=rows;FULL_ROWS=rows;WORKSHEET_ACCOUNTS=[account];SHEET_OUT=[];
    ensureRawPreviews();
    const item=SHEET_OUT[0],previewRows=item.sel.flatMap(group=>group.rows);
    window.__largeAccountFixture={account,rows,item,previewRows};
  `);
  const result = w.eval(`({
    total:window.__largeAccountFixture.item.rawRows.length,
    count:window.__largeAccountFixture.item.count,
    preview:window.__largeAccountFixture.previewRows.length,
    renderedRows:(sheetHTML(window.__largeAccountFixture.account,window.__largeAccountFixture.item.sel).match(/class="item /g)||[]).length,
    fullSample:computeSample(0,{m:'top',base:'d',tmode:'p'},100,[]).res.count,
    bannerLimit:SAMPLE_RAW_PREVIEW_LIMIT
  })`);
  assert.deepEqual(JSON.parse(JSON.stringify(result)),{total:1200,count:1200,preview:540,renderedRows:540,fullSample:1200,bannerLimit:540});
  assert.deepEqual(errors,[]);
});

test('sampling preview shows one page at a time with first, previous, next, last and account rail navigation', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`
    ACCOUNT_LEVELS=[{code:'کد حساب',title:'عنوان حساب'}];
    const account={levelIdx:0,keyPath:['100|حساب انتخابی'],key:'100|حساب انتخابی',code:'100',title:'حساب انتخابی',pathLabel:'حساب انتخابی'};
    const second={levelIdx:0,keyPath:['200|حساب دوم'],key:'200|حساب دوم',code:'200',title:'حساب دوم',pathLabel:'حساب دوم'};
    ACCOUNT_ROWS=[];FULL_ROWS=[];WORKSHEET_ACCOUNTS=[account,second];SHEET_OUT=[account,second].map((w,i)=>({i,w,sel:[],count:0,unit:'row',rawRows:[],rawPreview:false,cfg:{...SAMP_CFG},target:'',excludedRows:[],manualSelectedRows:[]}));
    sampleTemplatePreparePrint=host=>{const source=host.querySelector('.sampling-template');host.replaceChildren();return Array.from({length:5},(_,i)=>{const box=document.createElement('div');box.className='sample-paper-box';box.style.setProperty('--sample-full-width','297mm');const page=source.cloneNode(true);page.classList.add('sample-print-page');const number=document.createElement('div');number.className='sample-page-num';number.textContent='صفحه '+faNum(i+1)+' از ۵';page.querySelector('.inner').append(number);box.append(page);host.append(box);return page;});};
    renderOutputStep();
  `);
  const initial=w.eval(`(()=>{const view=document.querySelector('.sheetwrap:not(.hide)'),canvas=view.querySelector('[data-sheet-canvas]'),item=SHEET_OUT[0],rail=document.querySelector('#sampleAccountRail');return {visible:canvas.children.length,pages:item.previewPages.length,railAfterPreview:!!(document.querySelector('#sheetViews').compareDocumentPosition(rail)&Node.DOCUMENT_POSITION_FOLLOWING),pagerAfterRail:!!(rail.compareDocumentPosition(document.querySelector('#samplePreviewPagination'))&Node.DOCUMENT_POSITION_FOLLOWING),duplicateAccountStrip:!!document.querySelector('#wsAccountsArea'),railNames:[...document.querySelectorAll('#sheetTabs [data-tab]')].map(button=>button.textContent.trim()),removeControls:rail.querySelectorAll('[data-account-remove]').length,hasDecorativeX:rail.textContent.includes('×'),railArrows:rail.querySelectorAll('[data-account-scroll]').length,railHeight:getComputedStyle(rail).height,railHasHeading:!!rail.querySelector('.sample-account-rail-label'),status:document.querySelector('#samplePreviewPagination [data-preview-page-status]').textContent};})()`);
  assert.equal(initial.visible,1,'only the current physical page is attached to the preview DOM');
  assert.ok(initial.pages>1,'remaining pages are retained for page-by-page navigation');
  assert.ok(initial.railAfterPreview,'selected account names are placed beneath the preview');
  assert.deepEqual(Array.from(initial.railNames),['حساب انتخابی','حساب دوم']);
  assert.equal(initial.pagerAfterRail,true,'page controls appear after the account tabs');
  assert.equal(initial.duplicateAccountStrip,false,'the selected accounts are displayed only below the preview');
  assert.equal(initial.removeControls,0,'the extra account close controls are removed');
  assert.equal(initial.hasDecorativeX,false,'no stray close mark appears beside a truncated account name');
  assert.equal(initial.railArrows,2,'scroll controls are available at both ends of the account rail');
  assert.equal(initial.railHeight,'40px','the account rail is sized close to its buttons');
  assert.equal(initial.railHasHeading,false,'the rail shows only the account buttons, without the explanatory heading');
  assert.match(initial.status,/صفحه ۱ از/);
  const navigation=w.eval(`(()=>{const view=document.querySelector('.sheetwrap:not(.hide)'),canvas=view.querySelector('[data-sheet-canvas]'),nav=document.querySelector('#samplePreviewPagination'),status=()=>nav.querySelector('[data-preview-page-status]').textContent;const first=status();nav.querySelector('[data-preview-page="next"]').click();const second=status(),onePage=canvas.children.length===1;nav.querySelector('[data-preview-page="last"]').click();const last=status();nav.querySelector('[data-preview-page="prev"]').click();const beforeLast=status();nav.querySelector('[data-preview-page="first"]').click();return {first,second,last,beforeLast,onePage,returned:status()};})()`);
  assert.match(navigation.second,/صفحه ۲ از/);assert.match(navigation.last,/صفحه [۰-۹]+ از/);assert.notEqual(navigation.beforeLast,navigation.last);assert.ok(navigation.onePage);assert.equal(navigation.returned,navigation.first);
  const accountSwitch=w.eval(`(()=>{const printable=document.createElement('div');sampleCopyPreviewForPrint(document.querySelector('.sheetwrap:not(.hide)'),printable);const printPages=printable.querySelectorAll('.sample-paper-box').length;document.querySelector('#sheetTabs [data-tab="1"]').click();const active=ACTIVE_SHEET,visible=document.querySelector('.sheetwrap:not(.hide) [data-sheet-canvas]').children.length;document.querySelector('#sheetTabs [data-tab="0"]').click();return {printPages,active,visible,firstRestored:ACTIVE_SHEET===0};})()`);
  assert.deepEqual(JSON.parse(JSON.stringify(accountSwitch)),{printPages:5,active:1,visible:1,firstRestored:true});
  const applied=await w.eval(`(()=>{const seen=[];runSampling=(index,cfg,target)=>{seen.push({index,percent:cfg.percent??SAMP_TARGET,target});return true;};SAMP_CFG={...SAMP_CFG,m:'top',tmode:'p'};document.querySelector('#sampleOutputSettings .samp-val').value='60';document.querySelector('#applyAllSamplesBtn').click();return new Promise(resolve=>setTimeout(()=>resolve(seen),180));})()`);
  assert.equal(applied.length,2,'the shared apply action processes every selected account');
  assert.ok(applied.every(call=>call.target==='60'&&call.percent==='60'),'the one 60 percent target is sent to every account');
  const cappedPages=w.eval(`(()=>{SHEET_OUT[0].rawPreview=true;sampleTemplatePreparePrint=host=>{host.replaceChildren();return Array.from({length:35},(_,i)=>{const box=document.createElement('div');box.className='sample-paper-box';box.style.setProperty('--sample-full-width','297mm');const page=document.createElement('div');page.className='sample-print-page';const number=document.createElement('div');number.className='sample-page-num';number.textContent='صفحه '+faNum(i+1)+' از ۳۵';page.append(number);box.append(page);host.append(box);return page;});};renderOutputStep();return {count:SHEET_OUT[0].previewPages?.length,truncated:SHEET_OUT[0].previewPageTruncated,last:SHEET_OUT[0].previewPages?.at(-1)?.querySelector('.sample-page-num')?.textContent,banner:document.querySelector('.sheetwrap:not(.hide) .raw-preview-banner')?.textContent};})()`);
  assert.equal(cappedPages.count,30,'a long raw preview never exposes more than thirty physical pages');
  assert.equal(cappedPages.truncated,true);
  assert.match(cappedPages.last,/صفحه ۳۰ از ۳۰/);
  assert.match(cappedPages.banner,/پس از ۳۰ صفحه متوقف شده/);
  assert.deepEqual(errors,[]);
});

test('sampling includes transfer, settlement and closing-text events unless the user manually excludes them', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  w.eval(`
    ACCOUNT_LEVELS=[{code:'کد حساب',title:'عنوان حساب',label:'معین'}];
    const account={levelIdx:0,keyPath:['100|حساب آزمایشی'],key:'100|حساب آزمایشی',code:'100',title:'حساب آزمایشی',pathLabel:'حساب آزمایشی'};
    const rows=[
      {'کد حساب':'100','عنوان حساب':'حساب آزمایشی','شماره سند':'1','شماره ردیف':'1','تاریخ':'1404/01/01','نوع سند':'عمومی','شرح سند':'انتقال مانده','شرح ردیف':'انتقال مانده حساب','بدهکار':60,'بستانکار':0},
      {'کد حساب':'100','عنوان حساب':'حساب آزمایشی','شماره سند':'2','شماره ردیف':'2','تاریخ':'1404/01/02','نوع سند':'عمومی','شرح سند':'سند تسویه','شرح ردیف':'تسویه حساب','بدهکار':30,'بستانکار':0},
      {'کد حساب':'100','عنوان حساب':'حساب آزمایشی','شماره سند':'3','شماره ردیف':'3','تاریخ':'1404/01/03','نوع سند':'عمومی','شرح سند':'بستن حساب','شرح ردیف':'بستن حساب‌های موقت','بدهکار':10,'بستانکار':0}
    ];
    ACCOUNT_ROWS=rows;WORKSHEET_ACCOUNTS=[account];SHEET_OUT=[];
    SAMP_CFG={m:'top',base:'d',tmode:'p',xfer:true};
    window.__samplingPopulationFixture={account,rows};
  `);
  const result = w.eval(`computeSample(0,SAMP_CFG,'100',[])`);
  const rows = w.__samplingPopulationFixture.rows;
  assert.equal(result.res.count, 3, '100 percent should sample all three events');
  assert.deepEqual(Array.from(result.res.sel.flatMap(group => group.rows), row => row['شماره سند']), Array.from(rows, row => row['شماره سند']));
  assert.deepEqual(Array.from(w.eval('sampleEffectiveExcluded([])')), [], 'no rows are automatically excluded');
  assert.deepEqual(Array.from(w.eval('sampleEffectiveExcluded([ACCOUNT_ROWS[0]])')), [rows[0]], 'manual population exclusion remains available');
  const ledgerHtml = w.eval(`sampleLedgerTableHTML({i:0,w:window.__samplingPopulationFixture.account,rawRows:ACCOUNT_ROWS,excludedRows:[],manualSelectedRows:[],cfg:SAMP_CFG})`);
  assert.doesNotMatch(ledgerHtml, /transfer-candidate|احتمال انتقال|کنارگذاری خودکار/);
  assert.equal(w.document.querySelector('#sampleOutputSettings .xfer-opt'), null);
  assert.deepEqual(errors, []);
});

test('explicitly selected temporary and permanent closing vouchers are omitted from pre-closing sampling populations', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await login(w);
  const data = [
    {'کد حساب':'100','عنوان حساب':'حساب آزمایشی','شماره سند':'1','شماره ردیف':'1','تاریخ':'1404/01/01','نوع سند':'عمومی','شرح سند':'گردش عادی','شرح ردیف':'عادی','بدهکار':'60','بستانکار':'0'},
    {'کد حساب':'100','عنوان حساب':'حساب آزمایشی','شماره سند':'2','شماره ردیف':'2','تاریخ':'1404/01/02','نوع سند':'عمومی','شرح سند':'گردش عادی دوم','شرح ردیف':'عادی','بدهکار':'30','بستانکار':'0'},
    {'کد حساب':'100','عنوان حساب':'حساب آزمایشی','شماره سند':'3','شماره ردیف':'3','تاریخ':'1404/01/03','نوع سند':'عمومی','شرح سند':'بستن حساب','شرح ردیف':'بستن حساب‌های موقت','بدهکار':'10','بستانکار':'0'},
  ];
  w.eval(`
    ACCOUNT_LEVELS=[{code:'کد حساب',title:'عنوان حساب',label:'معین'}];
    const account={levelIdx:0,keyPath:['100|حساب آزمایشی'],key:'100|حساب آزمایشی',code:'100',title:'حساب آزمایشی',pathLabel:'حساب آزمایشی'};
    const rows=${JSON.stringify(data)};FULL_ROWS=ACCOUNT_ROWS=rows;
    CLOSING_REVIEW={source:rows,decisions:new Map([['3','temporary']]),suggestions:new Map()};
    WORKSHEET_ACCOUNTS=[account];SHEET_OUT=[];SAMP_CFG={m:'top',base:'d',tmode:'p',xfer:false};
    window.__closeFixture={account,rows};
  `);
  const rows = w.__closeFixture.rows;
  const excluded = w.eval('sampleEffectiveExcluded([],[],window.__closeFixture.rows)');
  assert.deepEqual(Array.from(excluded), [rows[2]], 'the explicitly classified closing voucher is excluded even when automatic text heuristics are off');
  const result = w.eval("computeSample(0,SAMP_CFG,'60',[])");
  assert.equal(result.res.count,1,'sample size is calculated using only pre-closing movements');
  assert.deepEqual(Array.from(result.res.sel.flatMap(group=>group.rows),row=>row['شماره سند']),['1'],'the selected close document cannot be sampled');
  const html=w.eval(`sampleLedgerTableHTML({i:0,w:window.__closeFixture.account,rawRows:window.__closeFixture.rows,excludedRows:[],manualSelectedRows:[]})`);
  assert.match(html,/class="excluded /,'the closing voucher is visibly marked out of the pre-closing population');
  const manuallyKept=w.eval('sampleEffectiveExcluded([], [window.__closeFixture.rows[2]], window.__closeFixture.rows)');
  assert.deepEqual(Array.from(manuallyKept),[rows[2]],'manually selecting a closing voucher as a sample does not override its confirmed close type');
  const permanent=w.eval("CLOSING_REVIEW.decisions=new Map([['3','permanent']]);sampleEffectiveExcluded([],[],window.__closeFixture.rows)");
  assert.deepEqual(Array.from(permanent),[rows[2]],'the same pre-close rule applies to explicitly selected permanent-closing documents');
  assert.deepEqual(errors,[]);
});
