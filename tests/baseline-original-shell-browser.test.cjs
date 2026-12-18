'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');

test('baseline HTML opens without the later demo shell and retains decimal functions and guards', {skip:!process.env.CHROMIUM_PATH&&'Set CHROMIUM_PATH',timeout:60000},async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await page.waitForURL('**/audit-google-auto.html');
  assert.equal(await page.locator('#demoLogin').count(),0);
  assert.equal(await page.locator('#projectMeta').isVisible(),true);
  assert.equal(await page.locator('#homeFile').count(),1);
  const result=await page.evaluate(()=>{
    const a=auditDecimalParse('1.7');
    const sum=auditDecimalAdd(a,a);
    return {raw:auditDecimalRawString(sum),display:auditDecimalRoundedInteger(sum).toString(),guard:typeof auditFractionAffected};
  });
  assert.deepEqual(result,{raw:'3.4',display:'3',guard:'function'});
  assert.deepEqual(errors,[]);
 } finally {await browser.close();}
});
