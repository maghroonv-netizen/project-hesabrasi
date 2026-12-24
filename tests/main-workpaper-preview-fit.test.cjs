'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require.resolve('../audit-google-auto-redesigned.html'),'utf8');
const fit=html.match(/function fitMainWorkpaperPreview\([\s\S]*?\n\}/);
assert.ok(fit,'responsive main-workpaper preview fit function exists');

test('main workpaper preview fits the available workspace width and preserves full-size printing',()=>{
 const page={style:{},dataset:{}};
 const host={clientWidth:700,parentElement:{clientWidth:700},getBoundingClientRect:()=>({width:700}),querySelectorAll:()=>[page]};
 const sandbox={document:{getElementById:()=>host},window:{addEventListener(){}}};
 vm.createContext(sandbox);
 vm.runInContext(`let MW_PREVIEW_RESIZE_BOUND=false;${fit[0]};fitMainWorkpaperPreview();`,sandbox);
 assert.ok(Math.abs(Number(page.style.zoom)-((700-20)/(297*96/25.4)))<1e-10);
 assert.equal(page.dataset.mwPreviewZoom,page.style.zoom);
 assert.ok(html.includes('.mw-preview{box-sizing:border-box;width:100%;min-width:0;max-width:100%;overflow-x:hidden;overflow-y:visible;'),'the preview region is constrained to its actual workspace width');
 assert.ok(html.includes('fitMainWorkpaperPreview(host);'),'newly paginated sheets are fitted after rendering');
 assert.ok(html.includes("clone.style.removeProperty('zoom');clone.removeAttribute('data-mw-preview-zoom');"),'print clones do not inherit the smaller screen-preview zoom');
});
