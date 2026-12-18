'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright-core');
const source=fs.readFileSync('lib/audit-decimal.js','utf8'),executablePath=process.env.CHROMIUM_PATH;
test('independent decimal engine works in Chromium without loading the application',{skip:!executablePath&&'Set CHROMIUM_PATH',timeout:30000},async()=>{
 const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('about:blank');await page.addScriptTag({content:source});
  const result=await page.evaluate(()=>{const d=window.AuditDecimal,a=d.parseDecimal('1.7'),b=d.add(a,a),large=d.parseDecimal('9007199254740993.0001');let coerced=false,invalid=false;try{Number(large);}catch{coerced=true;}try{d.parseDecimal('1,2');}catch{invalid=true;}return {raw:d.toRawString(b),display:d.formatDisplay(b),large:d.toRawString(large),cmp:d.compare(large,d.parseDecimal('9007199254740993.0002')),coerced,invalid,frozen:Object.isFrozen(a)};});
  assert.deepEqual(result,{raw:'3.4',display:'۳',large:'9007199254740993.0001',cmp:-1,coerced:true,invalid:true,frozen:true});assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('Chromium compares large opposite signs and sums canceling overflow without losing scale',{skip:!executablePath&&'Set CHROMIUM_PATH',timeout:30000},async()=>{
 const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('about:blank');await page.addScriptTag({content:source});
  const result=await page.evaluate(()=>{const d=window.AuditDecimal,p=d.parseDecimal,max='9'.repeat(1000),a=p(max),b=p('-'+max),part=p('0.0001');let overflow=false;try{d.sum([a,p('1')]);}catch(e){overflow=e.code==='PRECISION';}return {cmp:d.compare(a,b),sum:d.toRawString(d.sum([a,p('1'),part,p('-1'),p('-0.0001')])),overflow};});
  assert.equal(result.cmp,1);assert.equal(result.sum,'9'.repeat(1000));assert.equal(result.overflow,true);assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
