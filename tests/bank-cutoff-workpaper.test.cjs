'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const {indexedDB}=require('fake-indexeddb');
const html=fs.readFileSync(path.join(__dirname,'..','audit-google-auto-redesigned.html'),'utf8');
function boot(){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));vc.on('error',e=>errors.push(String(e)));
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://bank-cutoff.test/',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.indexedDB=indexedDB;w.scrollTo=()=>{};w.alert=()=>{};w.confirm=()=>true;w.print=()=>{};
  w.HTMLCanvasElement.prototype.getContext=()=>({font:'',measureText:t=>({width:String(t).length*8}),fillText(){},clearRect(){}});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.removeAttribute('open');};
 }});return {dom,w:dom.window,errors};
}
const fixture=`
 Object.assign(SHEET_CFG,{company:'شرکت آزمون',year:'۱۴۰۴',periodEnd:'۱۴۰۴/۱۲/۲۹'});
 ACCOUNT_LEVELS=[{code:'کد حساب کل',title:'عنوان حساب کل'},{code:'کد حساب معین',title:'عنوان حساب معین'},{code:'کد حساب تفصیلی',title:'عنوان حساب تفصیلی'}];
 const rows=[
  {'کد حساب کل':'100','عنوان حساب کل':'بانک‌ها','کد حساب معین':'110','عنوان حساب معین':'بانک نمونه','کد حساب تفصیلی':'01','عنوان حساب تفصیلی':'جاری','شماره سند':'O-1','تاریخ':'۱۴۰۴/۰۱/۰۱','شرح سند':'افتتاحیه سال','شرح ردیف':'مانده افتتاحیه','نوع سند':'ابتدای سال','بدهکار':'1000.00','بستانکار':'0'},
  ...Array.from({length:7},(_,i)=>({'کد حساب کل':'100','عنوان حساب کل':'بانک‌ها','کد حساب معین':'110','عنوان حساب معین':'بانک نمونه','کد حساب تفصیلی':'01','عنوان حساب تفصیلی':'جاری','شماره سند':'V-'+(i+1),'تاریخ':'۱۴۰۴/۱۲/'+String(20+i).padStart(2,'0'),'شرح سند':i===6?'مشترک | شرح سند':'تراکنش '+i,'شرح ردیف':i===6?'مشترک | شرح ردیف':'پرداخت '+i,'نوع سند':'روزانه','بدهکار':String(i+1)+'.25','بستانکار':'0'})),
  {'کد حساب کل':'100','عنوان حساب کل':'بانک‌ها','کد حساب معین':'110','عنوان حساب معین':'بانک نمونه','کد حساب تفصیلی':'01','عنوان حساب تفصیلی':'جاری','شماره سند':'Z-1','تاریخ':'۱۴۰۴/۱۲/۲۹','شرح سند':'سند اختتامیه','شرح ردیف':'انتقال','نوع سند':'روزانه','بدهکار':'20','بستانکار':'0'}
 ];
 ACCOUNT_ROWS=rows;FULL_ROWS=rows;ENTRY.phase='ready';
 CLOSING_REVIEW.decisions.set(closingDocKey('Z-1'),'permanent');
 window.HesabrasiBankCutoff.restore({version:1,sourceKey:'',selected:[],order:[],active:'',step:1,period:{start:'۱۴۰۴/۰۱/۰۱',end:'۱۴۰۴/۱۲/۲۹',nextStart:'۱۴۰۵/۰۱/۰۱',nextEnd:'',confirmed:true,sourceEnd:'۱۴۰۴/۱۲/۲۹',sourceYear:'1404'},accounts:{}});
 window.__bankFixture={rows};
`;
test('account 101 remains confirmable on mobile-sized layouts and accepting it closes the balance dialog',async()=>{
 const {dom,w,errors}=boot();Object.defineProperty(w,'innerWidth',{value:390,configurable:true});await new Promise(r=>setTimeout(r,50));w.eval(fixture);
 const rows=w.__bankFixture.rows,base=rows[1];
 rows.push(
  {...base,'کد حساب کل':'101','عنوان حساب کل':'بانک دوم','کد حساب معین':'210','عنوان حساب معین':'حساب جاری','کد حساب تفصیلی':'01','عنوان حساب تفصیلی':'شعبه یک'},
  {...base,'کد حساب کل':'101','عنوان حساب کل':'بانک دوم','کد حساب معین':'210','عنوان حساب معین':'حساب جاری','کد حساب تفصیلی':'02','عنوان حساب تفصیلی':'شعبه دو'}
 );
 const api=w.HesabrasiBankCutoff,host=w.document.createElement('div');w.document.body.append(host);api.open(host,{});
 host.querySelector('#bankCutoffOpenPicker').click();
 const modal=w.document.querySelector('#acctModal'),account101=[...modal.querySelectorAll('#modalTable tr.modal-row')].find(row=>row.dataset.key.startsWith('101|'));
 assert.ok(account101,'account 101 is present in the top-level balance list');
 account101.querySelector('input.wsCheck').click();
 const accept=modal.querySelector('#bankModalAccept');
 assert.equal(account101.querySelector('input.wsCheck').checked,true,'the selected account remains visibly checked after rerender');
 assert.equal(accept.disabled,false,'selecting account 101 never leaves confirmation disabled');
 assert.equal(api.snapshot().selected.length,2,'the selected major account resolves to its two detail accounts');
 w.eval('CURRENT_BANK_PICKER_ADAPTER=null');
 accept.click();
 assert.equal(modal.hidden,true,'confirmation dismisses the entire account-balance dialog');
 assert.equal(modal.getAttribute('aria-hidden'),'true');
 assert.equal(host.querySelectorAll('.bc-paper-account').length,2,'both details are accepted into the module');
 assert.deepEqual(errors,[]);dom.window.close();
});

test('bank cut-off workpaper registers independently and extracts exact account-level year-end vouchers',async()=>{
 const {dom,w,errors}=boot();await new Promise(r=>setTimeout(r,50));
 w.eval(fixture);
 const api=w.HesabrasiBankCutoff;assert.ok(api);assert.ok(w.HesabrasiWorkpaperRegistry.list().some(x=>x.id==='dev-workpaper:bank-cutoff'));
 const tree=api.buildAccountTree();assert.equal(tree.levels.length,3);const node=[...tree.nodes.values()].find(n=>n.pathCodes.join('|')==='100|110|01');assert.ok(node);assert.equal(node.title,'جاری');
 const host=w.document.createElement('div');w.document.body.append(host);api.open(host,{});assert.ok(host.querySelector('#bankCutoffWorkspace'));assert.equal(w.document.querySelector('#acctModal'),null,'the shared trial-balance picker is not open before the user asks for account selection');assert.ok(host.querySelector('#bankCutoffOpenPicker'),'the first page presents the account-selection button');assert.equal(host.querySelector('.bc-stage-nav'),null,'the obsolete multi-stage wizard is removed');host.querySelector('#bankCutoffOpenPicker').click();const modal=w.document.querySelector('#acctModal');assert.ok(modal?.classList.contains('open'),'bank cutoff reuses the existing sampling account-picker modal');assert.ok(modal.querySelector('#modalTable .wsCheck'));assert.ok(modal.querySelector('#sampleAcctPrev')&&modal.querySelector('#sampleAcctNext'),'the shared picker keeps its pagination controls');assert.equal(modal.querySelector('#bankModalSelectAll').hidden,false,'the shared picker offers select-all');const codeHeading=modal.querySelector('th[data-col="code"]');assert.ok(codeHeading,'shared sortable account headers are present');codeHeading.click();assert.equal(modal.querySelector('th[data-col="code"]').getAttribute('aria-sort'),'descending','clicking the code header reverses the deterministic sort');const first=modal.querySelector('#modalTable .wsCheck');first.click();assert.equal(api.snapshot().selected.length,1,'account selection requires a deliberate checkbox action and is retained');assert.equal(modal.querySelector('#bankModalAccept').disabled,false,'the confirm action stays enabled after a valid selection');modal.querySelector('#bankModalAccept').click();assert.equal(modal.hidden,true,'confirming selected accounts completely hides the account-balance page');assert.equal(modal.getAttribute('aria-hidden'),'true','the dismissed account-balance dialog is removed from the accessibility tree');assert.equal(api.snapshot().period.end,'1404/12/29','year boundaries are inferred from the case rather than an extra wizard stage');assert.equal(host.querySelectorAll('.bc-paper-account').length,1,'the preview appears immediately after account selection');assert.equal(host.querySelector('[data-bc-period-confirm]'),null,'the period-confirmation stage is removed');
 const result=api.groupVouchers(w.__bankFixture.rows,node,'current',api.snapshot().period);
 assert.equal(result.openingRows.length,1,'opening record is excluded from ordinary vouchers');assert.equal(result.closingRows.length,1,'user-confirmed closing record is excluded');assert.equal(result.records.length,7,'all actual year-end vouchers remain available');assert.equal(result.records.at(-1).document,'V-7');assert.equal(result.records.at(-1).debit.value,725n);assert.equal(result.records.at(-1).debit.scale,2);
 const printState=api.snapshot();assert.equal(api.restore(printState),true);api.open(host,{});const paper=host.querySelector('.bc-paper-account.active');assert.ok(paper,'final preview renders the selected bank as its own paper page');assert.equal(paper.querySelectorAll('.bc-template-page').length,1);assert.ok(paper.querySelector('.bc-template-page .bc-template-institute'),'the institution footer stays inside the same physical sheet');assert.equal(paper.querySelectorAll('.bc-template-inner table th').length,12,'grouped headings preserve a ten-column logical table');assert.equal([...paper.querySelectorAll('thead tr:first-child th')].reduce((sum,th)=>sum+(Number(th.getAttribute('colspan'))||1),0),10);assert.equal(paper.querySelectorAll('.bc-group').length,2,'year-end and next-period sections remain distinct');assert.equal(paper.querySelectorAll('.bc-data').length,10,'each period gets at least five rows');assert.equal(paper.querySelectorAll('.bc-sum').length,2);assert.equal(paper.querySelectorAll('.bc-diff').length,0,'the reconciliation difference row is omitted');const described=[...paper.querySelectorAll('.bc-data')].find(row=>row.cells[1]?.textContent==='V-۷');assert.ok(described,'the selected ledger voucher is rendered');assert.equal(described.cells[3].textContent,'مشترک | شرح سند | شرح ردیف','duplicate pipe-delimited descriptions appear once while distinct descriptions remain');assert.equal(paper.querySelector('.bc-template-issue'),null,'the issue-description box is omitted from the bank sheet');assert.equal(paper.textContent.includes('شرح ایراد'),false);assert.equal(paper.querySelector('.bc-template-frame h2'),null,'there is no extra band/title above the table');const warnings=host.querySelector('.bc-account-warnings.active');assert.ok(warnings,'account warnings are shown outside the paper preview');assert.equal(paper.contains(warnings),false);assert.equal(host.querySelector('.bc-paper-screen').contains(warnings),false,'warnings are rendered in their own container outside the paper previews');assert.ok(warnings.textContent.includes('صورتحساب بانکی'),'missing-statement warnings are visible outside the paper');assert.equal(paper.textContent.includes('صورتحساب بانکی بارگذاری'),false);assert.equal(paper.textContent.includes('فایل سال بعد موجود نیست'),false,'warnings stay outside the printable paper area');const picked=api.snapshot().accounts[node.key].bookCurrent;assert.equal(picked.length,5,'the five latest year-end vouchers are selected automatically');assert.deepEqual(picked,result.records.slice(-5).map(x=>x.id));const tabs=host.querySelector('.bc-bank-preview-tabs');assert.ok(tabs&&host.querySelector('.bc-paper-screen').compareDocumentPosition(tabs)&w.Node.DOCUMENT_POSITION_FOLLOWING,'account tabs sit below the preview');
 const saved=api.snapshot();assert.equal(saved.version,1);assert.equal(JSON.stringify(saved).includes('"wb"'),false);assert.equal(api.restore(saved),true);assert.equal(api.snapshot().period.end,'1404/12/29');
 assert.deepEqual(errors,[]);dom.window.close();
});
test('switching selected bank accounts changes the active preview without rebuilding or reflowing the page',async()=>{
 assert.ok(html.includes('.bc-paper-screen .bc-paper-account{grid-area:1/1;display:block;min-width:0;visibility:hidden;pointer-events:none}'),'all account sheets stay mounted in the same layout slot to prevent zoom/reflow when a tab changes');
 assert.ok(html.includes('event.preventDefault();event.stopPropagation()'),'tab activation cannot bubble into surrounding navigation or trigger browser scroll behavior');
 const {dom,w,errors}=boot();await new Promise(r=>setTimeout(r,50));w.eval(fixture);
 const api=w.HesabrasiBankCutoff,host=w.document.createElement('div');w.document.body.append(host);api.open(host,{});
 w.eval("ACCOUNT_ROWS.push({...ACCOUNT_ROWS[1],'کد حساب تفصیلی':'02','عنوان حساب تفصیلی':'پس‌انداز','شماره سند':'S-1'});FULL_ROWS=ACCOUNT_ROWS");
 const tree=api.buildAccountTree(),nodes=[...tree.nodes.values()].filter(n=>n.pathCodes?.length===3);assert.equal(nodes.length,2);
 const state=api.snapshot();state.selected=nodes.map(n=>n.key);state.order=nodes.map(n=>n.key);state.active=nodes[0].key;assert.equal(api.restore(state),true);api.open(host,{});
 const preview=host.querySelector('.bc-live-preview'),tabs=host.querySelectorAll('[data-bc-sheet]');assert.equal(tabs.length,2);assert.equal(host.querySelector('.bc-paper-account.active').dataset.bcPaperAccount,nodes[0].key);
 tabs[1].click();
 assert.equal(host.querySelector('.bc-live-preview'),preview,'tab switching preserves the preview DOM and scroll/zoom context');
 assert.equal(host.querySelector('.bc-paper-account.active').dataset.bcPaperAccount,nodes[1].key);
 assert.equal(host.querySelector('.bc-account-warnings.active').dataset.bcWarnings,nodes[1].key);
 assert.equal(tabs[0].getAttribute('aria-selected'),'false');assert.equal(tabs[1].getAttribute('aria-selected'),'true');assert.equal(api.snapshot().active,nodes[1].key);
 assert.deepEqual(errors,[]);dom.window.close();
});

test('bank statement parsing preserves cents and does not promote amount-only candidates to confirmed matches',async()=>{
 const {dom,w,errors}=boot();await new Promise(r=>setTimeout(r,50));w.eval(fixture);
 const account={statement:{confirmed:true,mapping:{date:0,description:1,debit:2,credit:3,amount:-1,direction:-1,reference:4,cheque:-1,balance:5},data:[
  ['۱۴۰۵/۰۱/۰۱','برداشت چک','2.25','0','R-1','97.75'],
  ['۱۴۰۵/۰۱/۰۲','واریز','0','1.10','R-2','98.85']
 ]},matches:{current:{},next:{}}};
 const parsed=w.HesabrasiBankCutoff.parseStatement(account);assert.equal(parsed.rows.length,2);assert.equal(parsed.rows[0].debit.value,225n);assert.equal(parsed.rows[0].debit.scale,2);assert.equal(parsed.rows[1].credit.value,11n);assert.equal(parsed.rows[1].credit.scale,1);
 assert.equal(account.matches.current[parsed.rows[0].id],undefined,'parsing never automatically confirms a candidate');
 assert.equal(w.auditDecimalRawString(parsed.rows[0].amount),'2.25');
 const api=w.HesabrasiBankCutoff,book={id:'BOOK-1',document:'BOOK-1',day:parsed.rows[1].day,date:parsed.rows[1].date,description:'',lines:['واریز'],debit:{value:11n,scale:1},credit:{value:0n,scale:0}};
 const suggestion=api.rowStatus(book,parsed.rows,parsed.dupes,{});assert.equal(suggestion.key,'probable','an amount/date candidate remains provisional');assert.notEqual(suggestion.key,'confirmed');
 const balance=api.bankBalanceCheck(parsed.rows);assert.equal(balance.status,'consistent');assert.equal(balance.checked,1);
 const insufficient=api.bankBalanceCheck([{...parsed.rows[0],balance:null}]);assert.equal(insufficient.status,'insufficient');
 assert.deepEqual(errors,[]);dom.window.close();
});
test('project capture persists bank-cutoff data and its changes use the existing case-store schedule',()=>{
 assert.match(html,/bankCutoff:window\.HesabrasiBankCutoff\?\.snapshot\?\.\(\)\|\|null/);
 assert.match(html,/window\.addEventListener\('audit-bank-cutoff-change',schedule\)/);
 assert.match(html,/if\(s\.bankCutoff\)\{if\(window\.HesabrasiBankCutoff\?\.restore\)/);
 assert.ok(html.includes('Independent bank cut-off workpaper'));
});

test('bank picker starts in a single workspace and the final print sheet uses the attached A4 template details',()=>{
 assert.match(html,/bankCutoffOpenPicker/);assert.match(html,/openAcctModal\(0,'bank-cutoff'\)/);assert.match(html,/CURRENT_MODAL_MODE==='bank-cutoff'/);assert.match(html,/bankModalSelectAll/);assert.match(html,/bc-paper-screen/);assert.match(html,/bc-paper-account \$\{/);
 for(const required of ['#9e0000','#475569','#334155','#64748b','#f4b183','#f8cbad','#fce4d6','#fffcf2','#005a9e','#0b4f8a','#8a2b0b','bc-template-header','bc-template-frame','thead{display:table-header-group','انتهای دوره','ابتدای دوره بعد'])assert.ok(html.includes(required),`missing template characteristic: ${required}`);
 assert.ok(html.includes('class=\"bc-account-warnings no-print'));assert.ok(html.includes('#bankCutoffWorkspace .bc-account-warnings{display:none!important}'),'external warnings are suppressed when printing the sheet');
});

test('bank cutoff typeface and table typography match the sampling workpaper',()=>{
 const family='"B Nazanin","BNazanin","Nazanin","HesabrasiVazir",Tahoma,sans-serif';
 assert.ok(html.includes(`font:11px/1.42 ${family}`),'bank sheet uses the sampling template base font and line height');
 assert.ok(html.includes(`.bc-template-outer *{font-family:${family}!important`),'the nested headings and cells cannot fall back to a different global font');
 assert.match(html,/\.bc-template-info\{[^}]*font-size:9\.2pt;font-weight:700;line-height:13\.2pt/);assert.match(html,/\.bc-template-header\{[^}]*font-size:9\.2pt;line-height:13\.2pt;font-weight:700/);assert.ok(html.includes('.bc-template-inner b,.bc-template-info b,.bc-template-sign b{color:#005a9e!important;font-weight:700!important')&&html.includes('.bc-template-info .bc-template-blue-line{color:#005a9e!important;font-weight:700!important'),'the company and subject rows, including their values, use sample blue and bold weight');
 assert.match(html,/\.bc-template-inner table\{[^}]*font-size:11\.5px;line-height:1\.25/);
 assert.match(html,/\.bc-template-inner th\{[^}]*background:#f4b183!important;color:#1f2937;font-size:11\.5px;line-height:1\.2;border-bottom:1\.3px solid #c65911;border-left:1px solid #c65911;font-weight:700/);assert.match(html,/\.bc-template-inner tbody td\{background:#fff!important;border-bottom:1px solid #475569/);
});

test('bank preview matches the sampling sheet grid while preserving the responsive A4 print area',()=>{
 assert.match(html,/\.bc-template-page\{position:relative;box-sizing:border-box;width:277mm;margin:0 auto 8px;background:#fff;overflow:visible/);
 assert.match(html,/\.bc-template-outer\{position:relative;box-sizing:border-box;width:100%;height:auto;margin:0;border:1\.8px solid #9e0000;border-radius:15px;padding:4px/);
 assert.match(html,/page\.style\.zoom=String\(scale\)/,'preview scales in layout instead of transforming and blurring the entire sheet');
 assert.match(html,/\.bc-template-inner\{box-sizing:border-box;width:100%;height:auto;min-height:0;overflow:visible;border:1\.2px solid #64748b;border-radius:12px;padding:5px/);
 assert.match(html,/\.bc-template-inner tbody td\{background:#fff!important;border-bottom:1px solid #475569;border-left:1px solid #475569/,'ordinary cells are white with gray-blue grid lines');
 assert.match(html,/\.bc-template-inner table\{box-sizing:border-box;width:100%;max-width:100%;margin:0;border-collapse:separate;border-spacing:0/);
 assert.match(html,/\.bc-template-inner \.bc-data\.bc-alt td\{background:#fffcf2/,'alternating cells use the sample sheet cream fill');
 assert.match(html,/\.bc-template-inner\{box-sizing:border-box;width:100%;height:auto;min-height:0;overflow:visible/);
 assert.match(html,/\.bc-template-page\{break-after:page;page-break-after:always;break-inside:avoid;page-break-inside:avoid;position:relative;width:277mm!important;height:auto!important;margin:0 auto!important;overflow:visible!important;zoom:1!important/,'each printed sheet stays full-width and intact');assert.match(html,/\.bc-paper-screen \.bc-paper-account\{display:none!important;visibility:hidden!important/,'non-active account previews are excluded from the PDF');assert.match(html,/\.bc-paper-screen \.bc-paper-account\.active\{display:block!important;visibility:visible!important/,'only the account preview selected by the user is printed');assert.match(html,/\.bc-template-inner td,\.bc-template-inner th\{height:5mm!important;padding:1px 3px!important;font-size:11\.5px!important;line-height:1\.12!important;background-color:#fff!important/,'print compresses cell spacing, not the sheet width, and preserves legible type');
 const widths=[...html.matchAll(/<col style="width:([\d.]+)%">/g)].slice(-10).map(m=>Number(m[1]));
 assert.deepEqual(widths,[5,7,9,22,10.5,10.5,8,11,11,6],'the ten columns use the exact sample-template proportions');assert.equal(widths.reduce((sum,x)=>sum+x,0),100,'the table column widths fill the available printable width exactly');assert.match(html,/\.bc-template-inner thead\{display:table-header-group\}/,'table headings repeat across printed pages');assert.match(html,/\.bc-template-inner tr\{break-inside:avoid;page-break-inside:avoid\}/,'printed rows are kept intact');assert.ok(html.includes("rule.textContent='@page{size:A4 landscape;margin:10mm}'"),'the print action uses landscape A4 with a 10mm margin without affecting other modules');
});

test('PDF print action keeps the institute with the sheet and does not print the other account tabs',async()=>{
 const {dom,w,errors}=boot();await new Promise(r=>setTimeout(r,50));w.eval(fixture);
 const api=w.HesabrasiBankCutoff,host=w.document.createElement('div');w.document.body.append(host);api.open(host,{});
 host.querySelector('#bankCutoffOpenPicker').click();const modal=w.document.querySelector('#acctModal');modal.querySelector('#modalTable .wsCheck').click();modal.querySelector('#bankModalAccept').click();
 const paper=host.querySelector('.bc-paper-account.active'),page=paper?.querySelector('.bc-template-page');assert.ok(page);assert.ok(page.contains(page.querySelector('.bc-template-institute')),'the institution line belongs to this sheet');const institute=page.querySelector('.bc-template-institute');assert.equal(institute.closest('.bc-template-outer'),page.querySelector('.bc-template-outer'),'the institution stays inside the outer frame');assert.equal(institute.closest('.bc-template-inner'),null,'the institution remains below the inner workpaper frame');assert.equal(host.querySelectorAll('.bc-paper-account').length,1);
 page.style.zoom='.5';host.querySelector('[data-bc-print]').click();assert.equal(page.style.zoom,'.5','the print path does not inherit or rewrite the responsive preview zoom');
 assert.ok([...w.document.head.querySelectorAll('style')].some(style=>style.textContent.includes('@page{size:A4 landscape;margin:10mm}')));
 w.dispatchEvent(new w.Event('afterprint'));assert.deepEqual(errors,[]);dom.window.close();
});

test('selecting a bank account auto-finds five next-year events by the chosen detail codes and skips the opening voucher',async()=>{
 const {dom,w,errors}=boot();await new Promise(r=>setTimeout(r,50));w.eval(fixture);
 const api=w.HesabrasiBankCutoff,host=w.document.createElement('div');w.document.body.append(host);api.open(host,{});
 host.querySelector('#bankCutoffOpenPicker').click();const modal=w.document.querySelector('#acctModal');modal.querySelector('#modalTable .wsCheck').click();modal.querySelector('#bankModalAccept').click();
 const common=w.__bankFixture.rows[1],nextRows=[
  {...common,'کد حساب کل':100,'کد حساب معین':110,'کد حساب تفصیلی':1,'شماره سند':'NEXT-OPEN','تاریخ':'۱۴۰۵/۰۱/۰۱','نوع سند':'ابتدای سال','شرح سند':'افتتاحیه سال بعد','بدهکار':'500','بستانکار':'0'},
  ...Array.from({length:7},(_,i)=>({...common,'کد حساب کل':100,'کد حساب معین':110,'کد حساب تفصیلی':1,'شماره سند':'NEXT-'+(i+1),'تاریخ':'۱۴۰۵/۰۱/'+String(i+2).padStart(2,'0'),'نوع سند':'روزانه','شرح سند':'گردش بعدی '+(i+1),'عنوان حساب تفصیلی':i===1?'جاری با عنوان تغییرکرده':'جاری','بدهکار':String(i+1),'بستانکار':'0'})),
  {...common,'کد حساب تفصیلی':'02','عنوان حساب تفصیلی':'بانک دیگری','شماره سند':'OTHER-1','تاریخ':'۱۴۰۵/۰۱/۰۲','نوع سند':'روزانه','بدهکار':'999','بستانکار':'0'}
 ];
 w.__bankNextFixture={rows:nextRows,documentReview:{closingDecisions:[]},name:'سال بعد.xlsx'};w.eval('SHARED_YEARS.next=window.__bankNextFixture');w.dispatchEvent(new w.Event('audit-shared-years-changed'));
 const selected=api.snapshot(),node=[...api.buildAccountTree().nodes.values()].find(n=>n.pathCodes.join('|')==='100|110|01');assert.ok(node);assert.equal(selected.period.nextStart,'1405/01/01');assert.equal(selected.period.nextEnd,'1405/01/08');assert.equal(selected.accounts[node.key].bookNext.length,5,'exactly five earliest next-year vouchers are auto-selected');
 const next=api.groupVouchers(nextRows,node,'next',selected.period);assert.equal(next.openingRows.length,1,'next-year opening voucher is excluded');assert.deepEqual(selected.accounts[node.key].bookNext,next.records.slice(0,5).map(x=>x.id));assert.equal(next.records.at(-1).document,'NEXT-7','rows belonging to other detail codes are not included');
 const paper=host.querySelector('.bc-paper-account.active');assert.ok(paper);const rows=[...paper.querySelectorAll('.bc-data')].map(tr=>tr.textContent);assert.ok(rows.some(row=>row.includes('NEXT-۱')),'the newly selected next-year ledger rows render in Persian digits');assert.ok(!rows.some(row=>row.includes('NEXT-OPEN')));
 const currentSearch=host.querySelector('[data-bc-ledger-search="current"]');assert.ok(currentSearch,'current-year manual selection is available');const removeCurrent=host.querySelector('[data-bc-ledger-choice="current"]:checked');assert.ok(removeCurrent);removeCurrent.checked=false;removeCurrent.dispatchEvent(new w.Event('change',{bubbles:true}));const currentSearchAfterRemove=host.querySelector('[data-bc-ledger-search="current"]');currentSearchAfterRemove.value='V-2';currentSearchAfterRemove.dispatchEvent(new w.Event('input',{bubbles:true}));let currentChoice=host.querySelector('[data-bc-ledger-choice="current"]');assert.ok(currentChoice&&!currentChoice.checked,'a current-year voucher outside the automatic five can be found');currentChoice.checked=true;currentChoice.dispatchEvent(new w.Event('change',{bubbles:true}));assert.ok(api.snapshot().accounts[node.key].bookCurrent.some(id=>api.groupVouchers(w.__bankFixture.rows,node,'current',selected.period).records.find(x=>x.id===id)?.document==='V-2'),'the current-year selection is independently changed');
 const nextSearch=host.querySelector('[data-bc-ledger-search="next"]');assert.ok(nextSearch,'next-year manual selection is available independently');const removeNext=host.querySelector('[data-bc-ledger-choice="next"]:checked');assert.ok(removeNext);removeNext.checked=false;removeNext.dispatchEvent(new w.Event('change',{bubbles:true}));const nextSearchAfterRemove=host.querySelector('[data-bc-ledger-search="next"]');nextSearchAfterRemove.value='NEXT-6';nextSearchAfterRemove.dispatchEvent(new w.Event('input',{bubbles:true}));let nextChoice=host.querySelector('[data-bc-ledger-choice="next"]');assert.ok(nextChoice&&!nextChoice.checked,'a next-year voucher outside the automatic five can be found');nextChoice.checked=true;nextChoice.dispatchEvent(new w.Event('change',{bubbles:true}));assert.ok(api.snapshot().accounts[node.key].bookNext.some(id=>api.groupVouchers(nextRows,node,'next',selected.period).records.find(x=>x.id===id)?.document==='NEXT-6'),'the next-year selection is independently changed');
 assert.deepEqual(errors,[]);dom.window.close();
});
