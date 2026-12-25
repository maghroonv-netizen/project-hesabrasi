'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');

const html=fs.readFileSync(path.join(__dirname,'..','audit-google-auto-redesigned.html'),'utf8');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('named demo user is greeted by name and Persian month-year is always month first',async t=>{
 const errors=[];
 const virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',error=>errors.push(error.message));
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://hesabrasi.test/',pretendToBeVisual:true,virtualConsole,beforeParse(window){window.scrollTo=()=>{};window.alert=()=>{};window.confirm=()=>true;window.print=()=>{};}});
 const w=dom.window;t.after(()=>w.close());
 await wait(300);
 const form=w.document.querySelector('#auditLoginForm');assert.ok(form);
 form.elements.username.value='نرگس حسابی';form.requestSubmit();await wait(40);
 assert.match(w.document.querySelector('#auditDashboard').textContent,/سلام، نرگس حسابی/);
 assert.equal(w.eval('SHEET_CFG.prep'),'نرگس حسابی');
 assert.equal(w.__AUDIT_DISPLAY_NAME,'نرگس حسابی');
 const date=new Date(2026,11,18),parts=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{month:'long',year:'numeric'}).formatToParts(date);
 const month=parts.find(part=>part.type==='month').value,year=parts.find(part=>part.type==='year').value;
 assert.equal(w.HesabrasiCaseMetadata.monthYear(date),`${month} ${year}`);
 assert.equal(w.eval('SHEET_CFG.date'),w.HesabrasiCaseMetadata.monthYear(new Date()));
 assert.match(w.eval('SHEET_CFG.date'),/^\S+\s+\S+$/,'stored preparation date is month followed by year');
 assert.equal(errors.length,0,errors.join('\n'));
});

test('main workpaper print omits site identity and suppresses browser print margins',()=>{
 const match=html.match(/function printPaper\(\)\{[\s\S]*?\n\}/);
 assert.ok(match,'main workpaper print handler exists');
 const source=match[0];
 assert.match(source,/document\.title=' '/,'the browser document title is blanked while printing');
 assert.match(source,/document\.title=originalTitle/,'the original document title is restored after printing');
 assert.match(source,/@page\{size:A4 landscape;margin:0!important\}/,'main workpaper print page has zero margins to exclude browser URL/date headers and footers');
 assert.doesNotMatch(source,/workers\.dev|https?:\/\//,'no site address is injected into the workpaper print clone');
});
