'use strict';
const {JSDOM,VirtualConsole}=require('jsdom');
const assert=require('node:assert/strict'),fs=require('node:fs'),test=require('node:test');
const html=fs.readFileSync('audit-google-auto.html','utf8');
const saved=JSON.stringify({v:1,order:['iranrouter','open_router'],slots:{iranrouter:{enabled:true,key:'ir-fake-test-key',model:'old/custom-model',modelCustomized:true}}});
function create(initial,calls){const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://example.test/',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.scrollTo=()=>{};w.localStorage.setItem('hesabrasi.aicore.v1',initial);w.fetch=async(url,init={})=>{calls.push({url:String(url),init});return {ok:true,status:200,headers:{get:()=> 'application/json'},json:async()=>String(url).endsWith('/models')?{data:[{id:'openai/gpt-6-luna',context_length:12000},{id:'deepseek/deepseek-v4.1-flash-1017',context_length:1048576},{id:'old/custom-model'}]}:{choices:[{message:{content:'ok'}}]}};};}});return {dom,errors};}
for(const suggested of ['openai/gpt-6-luna','deepseek/deepseek-v4.1-flash-1017']) test('IranRouter '+suggested+' can be selected, persisted and sent unchanged',async()=>{
 const calls=[],first=create(saved,calls);let dom=first.dom;
 try{await new Promise(r=>setTimeout(r,150));const w=dom.window,card=w.document.querySelector('[data-aihub-card="iranrouter"]'),select=card.querySelector('[data-f="simple-model-select"]'),model=card.querySelector('[data-f="model"]');
 assert.equal(model.value,'old/custom-model','existing model is not overwritten');assert(select.querySelector('option[value="'+suggested+'"]'));assert(!w.document.querySelector('[data-aihub-card="one_x_ai"] option[value="'+suggested+'"]'));assert.match(card.querySelector('[data-simple-model-status]').textContent,/تأیید نشده/);
 select.value=suggested;select.dispatchEvent(new w.Event('change',{bubbles:true}));assert.equal(model.value,suggested);assert.equal(w.HesabrasiAI.readySlots()[0].model,suggested);assert.equal(JSON.parse(w.localStorage.getItem('hesabrasi.aicore.v1')).slots.iranrouter.model,suggested);
 const result=await w.HesabrasiAI.testSlot('iranrouter');assert.equal(result.ok,true,result.detail);const req=calls.find(x=>x.url.endsWith('/chat/completions'));assert(req);assert.equal(req.url,'https://iranrouter.net/api/v1/chat/completions');assert.equal(JSON.parse(req.init.body).model,suggested);
 await w.HesabrasiAI.fetchModelsCatalog('iranrouter','ir-fake-test-key',true);assert.equal(select.querySelectorAll('option[value="'+suggested+'"]').length,1,'live catalog does not duplicate suggestion');assert.equal(select.value,suggested);
 const stored=w.localStorage.getItem('hesabrasi.aicore.v1');dom.window.close();const again=create(stored,[]);dom=again.dom;await new Promise(r=>setTimeout(r,150));assert.equal(dom.window.document.querySelector('[data-aihub-card="iranrouter"] [data-f="model"]').value,suggested);assert.deepEqual(first.errors,[]);assert.deepEqual(again.errors,[]);
 }finally{dom.window.close();}
});
