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
