// Regression smoke test for the final shared-year variance flow (v3/v4).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'audit-google-auto-redesigned.html'), 'utf8');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
function boot() {
  const errors = [], virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error.message));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', url: 'https://hesabrasi.test/', pretendToBeVisual: true, virtualConsole,
    beforeParse(window) { window.scrollTo = () => {}; window.alert = () => {}; window.confirm = () => true; window.print = () => {}; }
  });
  return { dom, window: dom.window, errors };
}

test('final expense-variance module reuses confirmed shared-year files and builds the real v3/v4 workpaper', async t => {
  const { dom, window: w, errors } = boot();
  t.after(() => w.close());
  await wait(250);
  const current = [
    {'کد حساب کل':'61','عنوان حساب کل':'هزینه اداری','کد حساب معین':'6101','عنوان حساب معین':'حقوق','بدهکار':'100','بستانکار':'0','شرح ردیف':'پرداخت حقوق','شرح سند':'','تاریخ':'1404/01/02'},
    {'کد حساب کل':'61','عنوان حساب کل':'هزینه اداری','کد حساب معین':'6102','عنوان حساب معین':'هزینه جاری','بدهکار':'30','بستانکار':'0','شرح ردیف':'هزینه خدمات','شرح سند':'','تاریخ':'1404/02/05'}
  ];
  const prior = [
    {'کد حساب کل':'61','عنوان حساب کل':'هزینه اداری','کد حساب معین':'6101','عنوان حساب معین':'حقوق','بدهکار':'80','بستانکار':'0','شرح ردیف':'پرداخت حقوق','شرح سند':'','تاریخ':'1403/01/02'},
    {'کد حساب کل':'61','عنوان حساب کل':'هزینه اداری','کد حساب معین':'6102','عنوان حساب معین':'هزینه جاری','بدهکار':'25','بستانکار':'0','شرح ردیف':'هزینه خدمات','شرح سند':'','تاریخ':'1403/02/05'}
  ];
  w.eval(`FULL_ROWS=${JSON.stringify(current)};ACCOUNT_ROWS=FULL_ROWS;currentHeaders=['کد حساب کل','عنوان حساب کل','کد حساب معین','عنوان حساب معین','بدهکار','بستانکار','شرح ردیف','شرح سند','تاریخ'];currentRows=${JSON.stringify(current.map(r=>Object.values(r)))};ENTRY.phase='ready';CUR_MODULE='home';SHARED_YEARS.prior=${JSON.stringify({name:'prior.xlsx',rows:prior,documentReview:{closingDecisions:[]}})};renderModuleHome();paint();`);
  assert.equal(w.sharedOpeningReady(), false, 'modules stay gated until the final app opening-review state is confirmed');
  w.sharedOpeningRestoreImport({ mappingSettings: { standard: [] }, lastOpeningNumbers: null });
  assert.equal(w.sharedOpeningReady(), true, 'the final app retains its shared opening confirmation gate');
  w.eval("gotoModule('variance','v3')");
  assert.equal(w.eval('CUR_MODULE'), 'variance');
  assert.equal(w.eval('CUR_STEP'), 'v3', 'the supplied final version enters the current variance selection stage');
  assert.ok(w.document.querySelector('#varianceV3 .sr-tb-table'), 'the real comparative balance is rendered');
  assert.ok(w.document.querySelector('#varianceV3').textContent.includes('1403') && w.document.querySelector('#varianceV3').textContent.includes('1404'), 'years are detected from current and prior file dates');
  const rows = w.document.querySelectorAll('#varianceV3 [data-vaccount]');
  assert.equal(rows.length, 2);
  rows[0].click();
  w.document.querySelector('#varianceV3 [data-vconfirm]').click();
  assert.equal(w.eval('CUR_STEP'), 'v4');
  assert.ok(w.document.querySelector('#varianceV4 .variance-paper-table'), 'the real printable workpaper is built after account selection');
  assert.ok(w.document.querySelectorAll('#varianceV4 .variance-data-row').length >= 1, 'the selected account balance is included in the generated workpaper');
  assert.equal(errors.length, 0, errors.join('\n'));
});
