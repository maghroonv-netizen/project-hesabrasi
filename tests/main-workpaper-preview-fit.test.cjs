'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require.resolve('../audit-google-auto-redesigned.html'),'utf8');
const fit=html.match(/function fitMainWorkpaperPreview\([\s\S]*?\n\}/);
assert.ok(fit,'responsive main-workpaper preview fit function exists');

test('main workpaper preview scales the exact print-sized page without changing its internal layout',()=>{
 const page={style:{},dataset:{},parentElement:null,before(){}};
 const host={clientWidth:700,parentElement:{clientWidth:700},classList:{contains:()=>false},getBoundingClientRect:()=>({width:700}),querySelectorAll:()=>[page]};page.parentElement=host;
 const frame={className:'',classList:{contains:value=>value==='mw-preview-paper-frame'},style:{},append(child){child.parentElement=this;}};
 const sandbox={document:{getElementById:()=>host,createElement:()=>frame},window:{addEventListener(){}}};
 vm.createContext(sandbox);
 vm.runInContext(`let MW_PREVIEW_RESIZE_BOUND=false;${fit[0]};fitMainWorkpaperPreview();`,sandbox);
 const scale=(700-20)/(297*96/25.4);
 assert.equal(page.style.zoom,'','screen preview no longer uses layout zoom that can change print geometry');
 assert.ok(Math.abs(Number(page.dataset.mwPreviewScale)-scale)<1e-10);
 assert.equal(page.style.transform,`scale(${scale})`);
 assert.match(frame.style.cssText,new RegExp(`width:${297*96/25.4*scale}px`));
 assert.match(frame.style.cssText,new RegExp(`height:${209.6*96/25.4*scale}px`));
 assert.ok(html.includes('.mw-preview{box-sizing:border-box;width:100%;min-width:0;max-width:100%;overflow-x:hidden;overflow-y:visible;'),'the preview region is constrained to its actual workspace width');
 assert.ok(html.includes('fitMainWorkpaperPreview(host);'),'newly paginated sheets are fitted after rendering');
 assert.ok(html.includes("clone.style.removeProperty('transform');clone.style.removeProperty('transform-origin');"),'the print clone removes only the screen fit transform, preserving the print-sized page');
});
