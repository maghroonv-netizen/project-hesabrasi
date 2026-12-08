import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createLocalProxy} from '../ai-local-proxy.mjs';

test('environment credential stays server-side and is isolated to the fixed IranRouter routes', async()=>{
 const calls=[],key='ir-test-secret-not-a-real-key';
 const server=createLocalProxy({iranrouterApiKey:key,fetchImpl:async(url,init)=>{calls.push({url,init});return new Response(JSON.stringify({data:[{id:'vendor/model'}]}),{headers:{'content-type':'application/json'}});}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
 const req=(route,opts={})=>new Promise((resolve,reject)=>{const r=http.request({hostname:'127.0.0.1',port,path:route,method:opts.method||'GET',headers:{host:`127.0.0.1:${port}`,...opts.headers}},res=>{let body='';res.on('data',x=>body+=x);res.on('end',()=>resolve({status:res.statusCode,body}));});r.on('error',reject);r.end(opts.body);});
 try{
  const page=await req('/audit-google-auto.html');assert.equal(page.status,200);assert.match(page.body,/window.HESABRASI_IRANROUTER_SERVER_KEY=true/);assert(!page.body.includes(key));
  assert.equal((await req('/api/ai/iranrouter/models',{headers:{'x-hesabrasi-proxy':'1',authorization:'Bearer browser-key'}})).status,200);assert.equal(calls.at(-1).url,'https://iranrouter.net/api/v1/models');assert.equal(calls.at(-1).init.headers.authorization,'Bearer '+key);
  const chat=await req('/api/ai/iranrouter/chat',{method:'POST',headers:{'x-hesabrasi-proxy':'1','content-type':'application/json'},body:'{"model":"unchanged","messages":[]}'});assert.equal(chat.status,200);assert.equal(calls.at(-1).url,'https://iranrouter.net/api/v1/chat/completions');assert.equal(calls.at(-1).init.headers.authorization,'Bearer '+key);assert.equal(calls.at(-1).init.body.toString(),'{"model":"unchanged","messages":[]}');assert(!chat.body.includes(key));
  assert.equal((await req('/api/ai/open_router/models',{headers:{'x-hesabrasi-proxy':'1',authorization:'Bearer previous'}})).status,200);assert.equal(calls.at(-1).init.headers.authorization,'Bearer previous');
  const count=calls.length;assert.equal((await req('/api/ai/iranrouter/models',{headers:{'x-hesabrasi-proxy':'1',origin:'https://evil.test'}})).status,403);assert.equal(calls.length,count);
 } finally {await new Promise(r=>server.close(r));}
});
test('placeholder is not a credential and malformed environment value fails closed',async()=>{
 assert.throws(()=>createLocalProxy({iranrouterApiKey:'invalid\r\nkey'}),/Invalid IRANROUTER_API_KEY/);
 const server=createLocalProxy({iranrouterApiKey:'ir-your-key-here',fetchImpl:async()=>new Response('{}')});await new Promise(r=>server.listen(0,'127.0.0.1',r));try{const url=`http://127.0.0.1:${server.address().port}/audit-google-auto.html`,res=await fetch(url);assert.doesNotMatch(await res.text(),/window.HESABRASI_IRANROUTER_SERVER_KEY=true/);}finally{await new Promise(r=>server.close(r));}
});
