/* Product layer for the standalone Hesabrasi file. This augments the existing app shell and leaves accounting engines untouched. */
(() => {
  'use strict';
  const $ = (selector, root = document) => root === document && /^[A-Za-z][\w-]*$/.test(selector) ? document.getElementById(selector) : root.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
  const AUTH_KEY = 'hesabrasi.demo.session.v1';
  const STORE_KEY = 'hesabrasi.workpaper-catalog.v1';
  const statusLabels = { notStarted:'شروع نشده', inProgress:'در حال انجام', review:'نیازمند بررسی', completed:'تکمیل شده', final:'نهایی شده' };
  const statusValues = Object.keys(statusLabels);
  const memoryScopes = Object.create(null);
  const developerCategories = new Map();
  const developerWorkpapers = new Map();
  const catalogTreeOpen = new Map([['position',true],['position-assets',true],['position-liabilities-equity',true],['income',true],['comprehensive',true],['tools',true]]);
  const workspaceTabs = [{key:'view:dashboard',label:'داشبورد',view:'dashboard'}];
  let activeTabKey='view:dashboard';
  let activeView = 'dashboard';
  let returnView = 'dashboard';
  let activeItemId = '';
  let activeCustomId = '';
  let navOpen = true;
  let headingSignature = '';
  let authUser = '';
  let baseCategories = [];
  let catalogItems = [];
  let uiStatus = '';
  const normalize = value => String(value ?? '').toLocaleLowerCase().replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
  const cfg = () => typeof SHEET_CFG !== 'undefined' ? SHEET_CFG : {};
  const rows = () => typeof FULL_ROWS !== 'undefined' ? FULL_ROWS : [];
  const accounts = () => typeof ACCOUNT_ROWS !== 'undefined' ? ACCOUNT_ROWS : [];
  const entry = () => typeof ENTRY !== 'undefined' ? ENTRY : { phase:'upload' };
  const modules = () => typeof MODULES !== 'undefined' ? MODULES : [];
  const moduleSteps = () => typeof MODULE_STEPS !== 'undefined' ? MODULE_STEPS : {};
  const currentModule = () => typeof CUR_MODULE !== 'undefined' ? CUR_MODULE : 'home';
  const appReady = () => rows().length > 0 && accounts().length > 0 && entry().phase === 'ready';

  const scopeKey = () => {
    const company = String(cfg().company || '').trim() || '__بدون-نام-پرونده__';
    const year = String(cfg().year || '').trim();
    return `${company}::${year}`;
  };
  const emptyScope = () => ({ customCategories:[], customWorkpapers:[], statuses:{}, favorites:[], recent:[] });
  function restoreCaseMetadata() {
    try {
      const saved=JSON.parse(localStorage.getItem('hesabrasi.case-meta.v1')||'null');
      if(saved&&typeof saved==='object'){
        for(const key of ['company','year','periodEnd','date','prep','rev'])if(typeof saved[key]==='string'&&(!cfg()[key]||!String(cfg()[key]).trim()))cfg()[key]=saved[key];
      }
      document.querySelectorAll('[data-project-cfg]').forEach(input=>{input.value=cfg()[input.dataset.projectCfg]||'';});
    } catch (_) {}
  }
  function persistCaseMetadata() {
    try {
      const saved={};for(const key of ['company','year','periodEnd','date','prep','rev'])saved[key]=String(cfg()[key]||'');
      localStorage.setItem('hesabrasi.case-meta.v1',JSON.stringify(saved));
    } catch (_) { uiStatus='اطلاعات پرونده در مرورگر ذخیره نشد.'; }
  }
  function jalaliMonthYear(date=new Date()) {
    try{return new Intl.DateTimeFormat('fa-IR-u-ca-persian',{month:'long',year:'numeric'}).format(date).replace(/‎/g,'').trim();}
    catch(_){return new Intl.DateTimeFormat('fa-IR',{month:'long',year:'numeric'}).format(date);}
  }
  function detectLedgerPeriod() {
    const info=$('metaDateDetection'),status=$('metaFileStatus'),yearInput=$('metaYear');
    const data=rows();
    if(!data.length){if(info)info.textContent='پس از بارگذاری دفتر، تاریخ‌های معتبر بررسی می‌شوند.';if(status)status.textContent='فایلی برای بررسی بارگذاری نشده است.';return null;}
    const headers=(Array.isArray(currentHeaders)&&currentHeaders.length?currentHeaders:Object.keys(data[0]||{})).map(String);
    const candidates=[];
    const fileTitle=String(SRE.latinDigits((typeof auditCurrentImportFile!=='undefined'&&auditCurrentImportFile?.name)||(typeof CP_LAB_META!=='undefined'&&CP_LAB_META?.file?.name)||''));
    const titleDates=[];
    for(const match of fileTitle.matchAll(/(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{8})/g)){try{const parsed=SRE.parseDate(match[0]);if(parsed?.ok)titleDates.push(parsed.day);}catch(_){}}
    for(const header of headers){
      const compact=normalize(header).replace(/[\s_-]/g,'');
      const headerScore=/(تاریخ|date)/i.test(compact)?(/(تاریخسند|تاریخ|documentdate|date)/i.test(compact)?10:3):0;
      if(!headerScore)continue;
      const values=[];for(const row of data){const raw=row?.[header];if(raw===null||raw===undefined||String(raw).trim()==='')continue;let parsed;try{parsed=SRE.parseDate(raw);}catch(_){parsed=null;}if(parsed?.ok)values.push(parsed.day);}
      if(values.length)candidates.push({header,headerScore,values});
    }
    if(titleDates.length)candidates.push({header:'عنوان فایل',headerScore:1,values:titleDates});
    candidates.sort((a,b)=>b.headerScore-a.headerScore||b.values.length-a.values.length);
    if(!candidates.length){if(info)info.textContent='ستون تاریخ معتبر پیدا نشد؛ عنوان فایل، عنوان ستون و نمونه مقادیر را بررسی کنید.';if(status)status.textContent='تاریخ فایل قابل تشخیص نبود.';return {ok:false,reason:'date-column-not-found'};}
    const top=candidates[0],tied=candidates.filter(candidate=>candidate.headerScore===top.headerScore&&candidate.values.length===top.values.length);
    if(tied.length>1){if(info)info.textContent=`چند ستون تاریخ معتبر پیدا شد (${tied.map(item=>item.header).join('، ')}). پایان دوره به‌طور خودکار تعیین نشد.`;return {ok:false,reason:'ambiguous-date-columns',columns:tied.map(item=>item.header)};}
    const latest=Math.max(...top.values),earliest=Math.min(...top.values),latestJ=SRE.dayToJalali(latest),earliestJ=SRE.dayToJalali(earliest),latestText=SRE.formatDay(latest),earliestText=SRE.formatDay(earliest);
    const multiYear=latestJ.jy!==earliestJ.jy;
    if(yearInput&&!yearInput.value){yearInput.value=String(latestJ.jy);cfg().year=String(latestJ.jy);persistCaseMetadata();}
    const range=`از ${earliestText} تا ${latestText}`;
    if(info)info.textContent=`${top.header==='عنوان فایل'?'عنوان فایل':'ستون «'+top.header+'»'}: ${top.values.length.toLocaleString('fa-IR')} تاریخ معتبر؛ بازهٔ اسناد ${range}. آخرین سند به‌تنهایی پایان قانونی دوره را ثابت نمی‌کند؛ تاریخ پایان را جداگانه بررسی و در صورت لزوم وارد کنید.${multiYear?' فایل بیش از یک سال شمسی دارد؛ دورهٔ اصلی نیازمند تأیید است.':''}`;
    if(status)status.textContent=`فایل دفتر خوانده شده · ${top.values.length.toLocaleString('fa-IR')} تاریخ معتبر · آخرین سند ${latestText}`;
    return {ok:true,column:top.header,count:top.values.length,earliest:earliestText,latest:latestText,jalaliYear:latestJ.jy,containsMultipleYears:multiYear};
  }
  function renderCaseStatus(){detectLedgerPeriod();}
  function renderAIWorkspace() {
    const host=$('auditAIWorkspace');if(!host)return;
    if(!host.querySelector('#auditAIControls'))host.innerHTML='<section class="audit-panel audit-ai-page"><div class="audit-panel-heading"><div><h2>هوش مصنوعی</h2><p>تنظیم ارائه‌دهنده، کلید API، مدل، آزمون اتصال و مصرف سرویس‌ها در همین بخش قرار دارند.</p></div></div><p class="audit-ai-warning">کلیدها در همین نشست مرورگر نگهداری می‌شوند. برای استفادهٔ حرفه‌ای، داده‌های محرمانه را فقط با رضایت و سیاست سازمانی ارسال کنید.</p><div id="auditAIControls"></div></section>';
    const controls=host.querySelector('#auditAIControls');
    for(const id of ['routerPanel','usageOpen']){const node=$(id);if(node&&node.parentElement!==controls)controls.append(node);}
    const panel=$('routerPanel');if(panel){const summary=panel.querySelector(':scope > summary');if(summary)summary.firstChild.textContent='تنظیمات اتصال و مدل‌های AI ';}
  }
  function installAIWorkspace() {renderAIWorkspace();}
  function readCatalog() {
    const key = scopeKey();
    if (memoryScopes[key]) return memoryScopes[key];
    try {
      const data = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      const saved = data.scopes && data.scopes[key];
      memoryScopes[key] = saved && typeof saved === 'object' ? { ...emptyScope(), ...saved } : emptyScope();
    } catch (_) { memoryScopes[key] = emptyScope(); }
    return memoryScopes[key];
  }
  function saveCatalog() {
    const key = scopeKey(), current = readCatalog();
    memoryScopes[key] = current;
    try {
      const data = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      data.version = 1; data.scopes ||= {}; data.scopes[key] = current;
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
      uiStatus = 'تغییرات در مرورگر همین دستگاه ذخیره شد.';
    } catch (_) { uiStatus = 'ذخیره‌سازی مرورگر در دسترس نیست؛ دادهٔ جدید فقط در همین نشست باقی می‌ماند.'; }
    window.dispatchEvent(new CustomEvent('hesabrasi-catalog-updated'));
  }
  function stableId(prefix) {
    const token = window.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return `${prefix}-${token}`;
  }
  function getSnapshot() {
    try { return window.HesabrasiMainWorkpaper?.getSnapshot?.() || { statements:[], accounts:[], mappingDone:false }; }
    catch (_) { return { statements:[], accounts:[], mappingDone:false }; }
  }
  function makeBaseCategories(snapshot) {
    const cats = [
      { id:'position', title:'صورت وضعیت مالی', parentId:'', kind:'root' },
      { id:'position-assets', title:'دارایی‌ها', parentId:'position', kind:'group' },
      { id:'position-liabilities-equity', title:'بدهی‌ها و حقوق مالکانه', parentId:'position', kind:'group' },
      { id:'income', title:'صورت سود و زیان', parentId:'', kind:'root' },
      { id:'comprehensive', title:'صورت سود و زیان جامع', parentId:'', kind:'root' },
      { id:'tools', title:'سایر کاربرگ‌ها و ابزارهای حسابرسی', parentId:'', kind:'root' },
      { id:'unclassified', title:'نیازمند طبقه‌بندی', parentId:'tools', kind:'group' }
    ];
    const statements = snapshot.statements || [];
    for (const statement of statements) {
      const id = String(statement.id);
      for (const group of (statement.groups || [])) {
        const gIndex = Number(group.index);
        const label = String(group.title || 'سایر اقلام');
        let parent = id === 'A-70' ? 'position-assets' : id === 'A-71' ? 'position-liabilities-equity' : id === 'A-72' ? 'income' : 'comprehensive';
        const key = `group:${id}:${gIndex}`;
        cats.push({ id:key, title:label, parentId:parent, kind:'statement-group', statementId:id, groupIndex:gIndex });
      }
    }
    let added=true;while(added){added=false;for(const cat of developerCategories.values()){if(!cats.some(item=>item.id===cat.id)&&cats.some(item=>item.id===cat.parentId)){cats.push({...cat});added=true;}}}
    for (const cat of readCatalog().customCategories || []) {
      if (cat && typeof cat.id === 'string' && typeof cat.title === 'string' && cat.id.startsWith('custom-category-')) cats.push(cat);
    }
    return cats;
  }
  function statusFor(id) {
    const store=readCatalog();
    return store.statuses[id] || store.customWorkpapers.find(item=>item.id===id)?.status || 'notStarted';
  }
  function setStatus(id, status) {
    if (!id || !statusLabels[status]) return;
    const store=readCatalog(); store.statuses[id] = status;
    const custom=store.customWorkpapers.find(item=>item.id===id); if(custom)custom.status=status;
    saveCatalog();
  }
  function categoryIdForAccount(account, snapshot) {
    if (!account.destination) return 'unclassified';
    const match = String(account.destination).match(/^(A-\d+)\|(\d+)\|/);
    if (match) return `group:${match[1]}:${Number(match[2])}`;
    const custom = String(account.destination).match(/^(A-\d+)\|custom\|/);
    return custom && Number.isInteger(account.destinationGroupIndex) ? `group:${custom[1]}:${account.destinationGroupIndex}` : 'unclassified';
  }
  function buildCatalog() {
    const snapshot = getSnapshot();
    baseCategories = makeBaseCategories(snapshot);
    const statements = snapshot.statements || [];
    const items = [];
    for (const sheet of statements) {
      const root = sheet.id === 'A-70' ? 'position-assets' : sheet.id === 'A-71' ? 'position-liabilities-equity' : sheet.id === 'A-72' ? 'income' : 'comprehensive';
      items.push({ id:`statement:${sheet.id}`, title:sheet.title, type:'statement', sheetId:sheet.id, categoryId:root, ready:appReady() });
      for (const group of sheet.groups || []) {
        for (const topic of group.topics || []) items.push({
          id:`topic:${sheet.id}:${group.index}:${topic.index}`, title:topic.title, type:'topic', sheetId:sheet.id,
          categoryId:`group:${sheet.id}:${Number(group.index)}`, ready:appReady(), topicKey:topic.key
        });
      }
    }
    const accounts = snapshot.accounts || [];
    for (const account of accounts) items.push({
      id:`account:${String(account.code)}`, title:`${String(account.code)} — ${String(account.title)}`,
      type:'account', code:String(account.code), destination:account.destination || '',
      categoryId:categoryIdForAccount(account, snapshot), ready:appReady()
    });
    const availableModules = modules().filter(module => ['sample','analysis','sr','variance'].includes(module.id));
    for (const module of availableModules) items.push({ id:`module:${module.id}`, title:module.name, description:module.desc || '', type:'module', moduleId:module.id, categoryId:'tools', ready:appReady() });
    for (const item of readCatalog().customWorkpapers || []) items.push({ ...item, type:'custom', ready:true });
    for (const def of developerWorkpapers.values()) if(baseCategories.some(cat=>cat.id===def.categoryId)) items.push({...def,type:'developer',ready:true});
    catalogItems = items;
    return { snapshot, items, categories:baseCategories };
  }
  function categoryPath(categoryId) {
    const cats = new Map(baseCategories.map(cat => [cat.id, cat]));
    const path = []; let current = cats.get(categoryId), guard = 0;
    while (current && guard++ < 20) { path.unshift(current.title); current = cats.get(current.parentId); }
    return path;
  }
  function updateCaseInfo() {
    const caseName = String(cfg().company || '').trim();
    const node = document.querySelector('.audit-nav-case b');
    if (node) node.textContent = caseName || 'پروندهٔ جدید';
    const header = document.querySelector('#auditShellCompany');
    if (header) header.textContent = caseName || 'پرونده‌ای انتخاب نشده';
  }
  function showView(view) {
    if(view==='details')view='files';
    activeView = view;
    const dashboard = $('auditDashboard'), meta = $('projectMeta'), wrap = document.querySelector('#auditShellContent>.wrap'), custom = $('auditCustomWorkspace'), ai=$('auditAIWorkspace'), developer=$('auditDeveloperWorkspace');
    if (dashboard) dashboard.hidden = view !== 'dashboard';
    if (meta) meta.hidden = !['details','files'].includes(view);
    if (wrap) wrap.hidden = !['core','files'].includes(view);
    if (custom) custom.hidden = view !== 'custom';
    if (ai) ai.hidden = view !== 'ai';
    if (developer) developer.hidden = view !== 'developer';
    document.body.classList.toggle('meta-stage-active', view === 'details');
    const content = $('auditShellContent'); if (content) content.dataset.activeView = view;
    renderProductHeading(); renderDashboard(); refreshSidebar();
  }
  function activeCaseStatus() {
    if (!rows().length || !accounts().length) return { ready:false, label:'فایل اکسل بارگذاری نشده', detail:'برای شروع کار با ماژول‌ها، فایل دفتر را از مدیریت پرونده وارد کنید.' };
    if (entry().phase !== 'ready') return { ready:false, label:'فایل در حال آماده‌سازی', detail:'تطبیق ستون‌ها و تأیید اطلاعات فایل هنوز کامل نشده است.' };
    return { ready:true, label:'دفتر آمادهٔ رسیدگی', detail:`${accounts().length.toLocaleString('fa-IR')} ردیف حساب آماده است.` };
  }
  function dashboardMarkup() {
    const { items } = buildCatalog();
    const all = items.filter(item => ['statement','account','module','custom','developer'].includes(item.type) && (item.type==='custom' || item.ready===true));
    const counts = { total:all.length, prepared:0, progress:0, complete:0, review:0 };
    for (const item of all) {
      const status = statusFor(item.id);
      if (status !== 'notStarted') counts.prepared++;
      if (status === 'inProgress') counts.progress++;
      if (status === 'completed' || status === 'final') counts.complete++;
      if (status === 'review') counts.review++;
    }
    const info = activeCaseStatus();
    const cards = [
      ['کل کاربرگ‌ها',counts.total,'قالب‌ها و کاربرگ‌های واقعی نرم‌افزار'],
      ['شروع‌شده',counts.prepared,'کاربرگ‌هایی با وضعیت ثبت‌شده'],
      ['در حال انجام',counts.progress,'بر پایهٔ وضعیت ذخیره‌شده'],
      ['تکمیل‌شده / نهایی',counts.complete,'وضعیت‌های تکمیل یا نهایی'],
      ['نیازمند بررسی',counts.review,'برای پیگیری حسابرس']
    ];
    const recents = readCatalog().recent.map(entry => ({ entry, item:all.find(item => item.id === entry.id) })).filter(x => x.item).slice(0,5);
    const quick = [
      { id:'module:sample', label:'نمونه‌گیری', icon:'◎' },
      { id:'module:analysis', label:'آنالیز حساب', icon:'⌕' },
      { id:'statement:A-70', label:'صورت وضعیت مالی', icon:'▤' },
      { id:'module:variance', label:'نوسانات هزینه', icon:'↗' }
    ].map(link => { const item=all.find(candidate=>candidate.id===link.id); return item ? `<button type="button" class="audit-quick-card ${item.ready?'':'is-disabled'}" data-catalog-open="${esc(item.id)}" ${item.ready?'':'disabled'}><span>${link.icon}</span><b>${esc(link.label)}</b><small>${item.ready?'بازکردن بخش':'پس از تأیید فایل دفتر'}</small></button>` : ''; }).join('');
    const recentHtml = recents.length ? recents.map(({item}) => `<button type="button" class="audit-recent-row" data-catalog-open="${esc(item.id)}"><span>${esc(item.title)}</span><small>${esc(statusLabels[statusFor(item.id)] || statusLabels.notStarted)}</small></button>`).join('') : '<p class="audit-empty-note">هنوز فعالیتی ثبت نشده است. پس از بازکردن یک کاربرگ، آخرین فعالیت‌ها اینجا دیده می‌شوند.</p>';
    return `<div class="audit-dashboard-wrap"><section class="audit-welcome"><div><span class="audit-eyebrow">میز کار حسابرسی</span><h1>سلام، ${esc(authUser || 'حسابرس')}</h1><p>وضعیت پرونده را ببینید و از همین‌جا به کاربرگ‌های واقعی برسید.</p></div><div class="audit-case-status ${info.ready?'is-ready':'is-pending'}"><span class="audit-status-dot"></span><div><b>${esc(info.label)}</b><small>${esc(info.detail)}</small></div></div></section><section class="audit-dashboard-case"><div><small>پروندهٔ فعال</small><b>${esc(String(cfg().company || '').trim() || 'هنوز مشخصات پرونده ثبت نشده')}</b><span>${cfg().year?`سال مالی ${esc(cfg().year)}`:'اطلاعات سربرگ هنوز تکمیل نشده'}</span></div><button type="button" class="audit-secondary" data-product-view="files">مدیریت پرونده / بارگذاری فایل‌های اکسل</button></section><section class="audit-metrics" aria-label="آمار کاربرگ‌ها">${cards.map(([title,value,hint])=>`<article class="audit-metric"><small>${title}</small><strong>${Number(value).toLocaleString('fa-IR')}</strong><span>${hint}</span></article>`).join('')}</section><div class="audit-dashboard-grid"><section class="audit-panel"><div class="audit-panel-heading"><div><h2>دسترسی سریع</h2><p>ماژول‌های واقعی نرم‌افزار؛ تا آماده‌شدن دفتر غیرفعال می‌مانند.</p></div><button type="button" class="audit-link-button" data-product-view="catalog">نمایش طبقه‌بندی کاربرگ‌ها</button></div><div class="audit-quick-grid">${quick || '<p class="audit-empty-note">ماژول آماده‌ای برای نمایش وجود ندارد.</p>'}</div></section><section class="audit-panel"><div class="audit-panel-heading"><div><h2>آخرین فعالیت‌ها</h2><p>از تاریخچهٔ واقعی همین مرورگر.</p></div></div><div class="audit-recent-list">${recentHtml}</div></section></div><p class="audit-dashboard-footnote">حالت ورود نمایشی است؛ وضعیت‌ها و کاربرگ‌های سفارشی روی همین مرورگر ذخیره می‌شوند.</p></div>`;
  }
  function renderDashboard() {
    const host = $('auditDashboard'); if (!host) return;
    if (activeView === 'dashboard') host.innerHTML = dashboardMarkup();
  }
  function statusControl(item) {
    if (!item) return '';
    return `<label class="audit-heading-status">وضعیت رسیدگی<select data-item-status="${esc(item.id)}">${statusValues.map(value=>`<option value="${value}" ${statusFor(item.id)===value?'selected':''}>${esc(statusLabels[value])}</option>`).join('')}</select></label>`;
  }
  function renderProductHeading() {
    const host = $('auditPageHeading'); if (!host) return;
    const item = catalogItems.find(entry => entry.id === activeItemId) || null;
    let crumb = 'داشبورد'; let title = 'داشبورد حسابرسی';
    if (activeView === 'details'||activeView === 'files') { crumb='مدیریت پرونده / بارگذاری فایل‌های اکسل'; title='مدیریت پرونده'; }
    else if (activeView === 'ai') { crumb='هوش مصنوعی'; title='تنظیمات هوش مصنوعی'; }
    else if (activeView === 'developer') { crumb='کاربرگ‌های توسعه‌دهنده'; title=item?.title||'کاربرگ'; }
    else if (activeView === 'catalog') { crumb='کاربرگ‌ها / طبقه‌بندی صورت‌های مالی'; title='درخت کاربرگ‌ها'; }
    else if (activeView === 'custom') { const custom=readCatalog().customWorkpapers.find(x=>x.id===activeCustomId); crumb=`کاربرگ‌ها / ${categoryPath(custom?.categoryId).join(' / ')}`; title=custom?.title || 'کاربرگ'; }
    else if (activeView === 'core' && item) { crumb=`${categoryPath(item.categoryId).join(' / ')} / ${item.title}`; title=item.title; }
    else if (activeView === 'core') { crumb='کاربرگ‌ها / ابزارهای حسابرسی'; title=(modules()).find(x=>x.id===CUR_MODULE)?.name || 'کاربرگ حسابرسی'; }
    const signature = `${activeView}|${crumb}|${title}|${item?.id||''}|${item?statusFor(item.id):''}`;
    if (signature === headingSignature) return;
    headingSignature = signature;
    host.innerHTML = `<div class="audit-page-title-main"><div><small>${esc(String(cfg().company||'').trim()||'پرونده‌ای تعریف نشده')}${cfg().year?' · '+esc(cfg().year):''}</small><h1>${esc(title)}</h1><nav class="audit-breadcrumb" aria-label="مسیر دسترسی">${esc(crumb)}</nav></div><div class="audit-heading-tools">${item?statusControl(item):''}</div></div>`;
  }
  function getAccountLabel(id) { return String(id||'').replace(/^account:/,''); }
  function refreshSidebar() {
    buildCatalog();
    const productNav = document.querySelector('#auditModuleNav .audit-product-nav');
    if (productNav) renderProductNav(productNav);
    updateCaseInfo();
  }
  function renderCategory(cat, categories, items, query) {
    const children = categories.filter(child => child.parentId === cat.id).sort((a,b)=>{
      const priority=child=>{
        if(cat.id==='position-assets')return child.title==='دارایی‌های جاری'?0:child.title==='دارایی‌های غیرجاری'?1:2;
        if(cat.id==='position-liabilities-equity')return child.title==='بدهی‌های جاری'?0:child.title==='بدهی‌های غیرجاری'?1:child.title==='حقوق مالکانه'?2:3;
        return 0;
      };
      return priority(a)-priority(b)||a.title.localeCompare(b.title,'fa');
    });
    const leaves = items.filter(item => item.categoryId === cat.id);
    const nested = children.map(child => renderCategory(child,categories,items,query)).join('');
    const entries = leaves.map(item => {
      const matches = !query || normalize(`${item.title} ${item.id} ${item.code||''} ${item.description||''}`).includes(query);
      if (!matches) return '';
      const fav = readCatalog().favorites.includes(item.id);
      const status = statusLabels[statusFor(item.id)] || statusLabels.notStarted;
      const disabled = item.ready === false && item.type !== 'custom';
      const kind = item.type === 'topic' ? 'سرفصل' : item.type === 'account' ? 'حساب کل' : item.type === 'module' ? 'ابزار' : 'کاربرگ';
      return `<div class="audit-tree-item"><button type="button" class="audit-tree-open" data-catalog-open="${esc(item.id)}" data-catalog-search-text="${esc(normalize(`${item.title} ${item.id} ${item.code||''} ${item.description||''} ${categoryPath(item.categoryId).join(' ')}`))}" ${disabled?'disabled':''} title="${esc(categoryPath(item.categoryId).join(' / '))}"><span class="audit-tree-kind">${kind}</span><b>${esc(item.title)}</b><small>${esc(status)}</small></button><button type="button" class="audit-tree-favorite ${fav?'is-favorite':''}" data-catalog-favorite="${esc(item.id)}" aria-label="${fav?'حذف از':'افزودن به'} علاقه‌مندی‌ها">${fav?'★':'☆'}</button></div>`;
    }).join('');
    const any = !!(nested || entries);
    if (!any) return '';
    const hasMatch = !!query;
    const details = cat.kind === 'topic' ? 'class="audit-tree-category audit-tree-leaf"' : 'class="audit-tree-category"';
    return `<details ${details} data-catalog-category="${esc(cat.id)}" ${query?'open':''}><summary>${esc(cat.title)}<span>${leaves.length?` ${leaves.length}`:''}</span></summary><div class="audit-tree-children">${nested}${entries}</div></details>`;
  }
  function toolCategory() {
    const categories = baseCategories;
    const items = catalogItems.filter(item=>item.type==='module'||item.type==='custom'||item.type==='developer');
    return renderCategory(categories.find(cat=>cat.id==='tools'),categories,items,'');
  }
  function renderProductNav(host) {
    const queryInput=host.querySelector('[data-catalog-search]'),query=normalize(queryInput?.value||'');
    const categories=baseCategories,items=catalogItems;
    const tree=categories.filter(cat=>!cat.parentId).map(cat=>renderCategory(cat,categories,items,query)).join('');
    const favoriteEntries=items.filter(item=>readCatalog().favorites.includes(item.id));
    const recents=readCatalog().recent.map(row=>items.find(item=>item.id===row.id)).filter(Boolean).slice(0,5);
    const compactLinks=list=>list.map(item=>`<button type="button" class="audit-nav-shortcut" data-catalog-open="${esc(item.id)}" ${item.ready===false?'disabled':''}>${esc(item.title)}</button>`).join('')||'<small class="audit-nav-empty">موردی ثبت نشده است.</small>';
    host.innerHTML=`<label class="audit-global-search-label"><span>جست‌وجوی سراسری</span><input type="search" data-catalog-search value="${esc(queryInput?.value||'')}" placeholder="نام فارسی، کد یا عنوان کاربرگ…" aria-label="جست‌وجوی سراسری کاربرگ‌ها"></label>
      <button type="button" class="audit-product-dashboard ${activeView==='dashboard'?'is-active':''}" data-product-view="dashboard"><span aria-hidden="true">⌂</span>داشبورد</button>
      <button type="button" class="audit-nav-shortcut ${['files','details'].includes(activeView)?'is-active':''}" data-product-view="files">مدیریت پرونده / بارگذاری فایل‌های اکسل</button>
      <button type="button" class="audit-nav-shortcut ${activeView==='ai'?'is-active':''}" data-product-view="ai">هوش مصنوعی</button>
      <div class="audit-tree-toolbar"><b>طبقه‌بندی کاربرگ‌ها</b><span>${items.filter(item=>['statement','account','module','custom','developer'].includes(item.type)).length.toLocaleString('fa-IR')} مورد</span></div>
      <div class="audit-product-tree" data-product-tree>${tree}</div>
      <details class="audit-product-section"><summary>علاقه‌مندی‌ها</summary><div class="audit-product-section-body">${compactLinks(favoriteEntries)}</div></details>
      <details class="audit-product-section"><summary>آخرین کاربرگ‌ها</summary><div class="audit-product-section-body">${compactLinks(recents)}</div></details>
      <div class="audit-product-footer"><span>${activeCaseStatus().ready?'● پرونده آمادهٔ رسیدگی':'○ هنوز دادهٔ دفتر تأیید نشده'}</span><button type="button" data-demo-logout>خروج از حساب</button></div>`;
    const treeHost=host.querySelector('[data-product-tree]');
    treeHost?.querySelectorAll('[data-catalog-category]').forEach(node=>{
      const id=node.dataset.catalogCategory;
      node.open=Boolean(query)||catalogTreeOpen.get(id)===true;
      node.addEventListener('toggle',()=>{if(!normalize(host.querySelector('[data-catalog-search]')?.value||''))catalogTreeOpen.set(id,node.open);});
    });
    host.querySelector('[data-catalog-search]')?.addEventListener('input',event=>{
      const q=normalize(event.target.value);
      treeHost?.querySelectorAll('[data-catalog-category]').forEach(node=>{
        const own=normalize(node.querySelector(':scope > summary')?.textContent||'').includes(q);
        const child=[...node.querySelectorAll('.audit-tree-open')].some(button=>(button.dataset.catalogSearchText||normalize(button.textContent)).includes(q));
        node.hidden=!!q&&!own&&!child;node.open=!!q&&(own||child)||!q&&catalogTreeOpen.get(node.dataset.catalogCategory)===true;
      });
      treeHost?.querySelectorAll('.audit-tree-item').forEach(row=>{const button=row.querySelector('.audit-tree-open');row.hidden=!!q&&!normalize(button?.textContent||'').includes(q);});
    });
  }
  function ensureProductNav() {
    const root = $('auditModuleNav'); if (!root) return;
    root.querySelector('.audit-nav-home')?.remove();
    root.querySelector('.audit-nav-case-workspace')?.remove();
    root.querySelectorAll('.audit-nav-bottom [data-shell-case], .audit-nav-bottom [data-shell-year-files]').forEach(node=>node.remove());
    let host = root.querySelector('.audit-product-nav');
    if (!host) { host=document.createElement('div'); host.className='audit-product-nav'; root.append(host); }
    renderProductNav(host);
  }
  function itemById(id) { return catalogItems.find(item=>item.id===id); }
  function recordRecent(item) {
    const store=readCatalog(); store.recent=[{id:item.id,at:Date.now()},...store.recent.filter(row=>row.id!==item.id)].slice(0,12);
    if (!store.statuses[item.id] || store.statuses[item.id]==='notStarted') {
      store.statuses[item.id]='inProgress';
      const custom=store.customWorkpapers.find(row=>row.id===item.id); if(custom)custom.status='inProgress';
    }
    saveCatalog();
  }
  function openCoreWorkpaper(item) {
    activeItemId=item.id;
    if (item.type==='module') {
      if (item.ready===false) { showView('dashboard'); return; }
      showView('core');
      const mod=(modules()).find(row=>row.id===item.moduleId);
      const step=(moduleSteps()[item.moduleId]||[])[0]?.n;
      gotoModule(item.moduleId,step);
      renderProductHeading();
      return;
    }
    if (item.type==='developer') {
      if(item.moduleId){showView('core');gotoModule(item.moduleId,item.step);renderProductHeading();return;}
      const host=$('auditDeveloperWorkspace');showView('developer');
      if(typeof item.open==='function'&&host){try{item.open(host,{id:item.id,title:item.title,categoryPath:categoryPath(item.categoryId),config:cfg(),rows:rows(),accounts:accounts()});}catch(error){host.textContent='اجرای کاربرگ تعریف‌شده ناموفق بود: '+String(error?.message||error);}}
      return;
    }
    if (item.type==='statement' || item.type==='topic' || item.type==='account') {
      if (item.ready===false) { showView('dashboard'); return; }
      showView('core');
      gotoModule('mainWorkpaper','mw1');
      window.setTimeout(()=>{
        const api=window.HesabrasiMainWorkpaper;
        if (item.type==='account') api?.open('accounts',item.code);
        else api?.open(item.sheetId,'');
        renderProductHeading();
      },0);
    }
  }
  function openItem(id) {
    buildCatalog();
    const item=itemById(id); if(!item)return;
    activeItemId=id;
    recordRecent(item);
    buildCatalog();
    if(item.type==='custom'){ activeCustomId=item.id;addWorkspaceTab({key:'item:'+item.id,label:item.title,view:'custom',itemId:item.id});renderCustomWorkpaper(item.id);showView('custom');return; }
    addWorkspaceTab({key:'item:'+item.id,label:item.title,view:'core',itemId:item.id,moduleId:item.moduleId||'mainWorkpaper'});
    openCoreWorkpaper(item);
  }
  function toggleFavorite(id) {
    const store=readCatalog(), list=store.favorites;
    store.favorites=list.includes(id)?list.filter(value=>value!==id):[...list,id];
    saveCatalog(); refreshSidebar(); renderDashboard();
  }
  function openCategoryPage() { showView('catalog'); renderCatalogPage(); }
  function renderCatalogPage() {
    const host=$('auditCatalogWorkspace'); if(!host)return;
    buildCatalog();
    const categories=baseCategories, items=catalogItems;
    const roots=categories.filter(cat=>!cat.parentId).map(cat=>renderCategory(cat,categories,items,'')).join('');
    host.innerHTML=`<section class="audit-panel audit-catalog-page"><div class="audit-panel-heading"><div><h2>درخت پویای کاربرگ‌ها</h2><p>کاربرگ‌های واقعی و سفارشی بر اساس طبقه‌بندی ثبت‌شده در جای خود قرار می‌گیرند.</p></div></div><div class="audit-product-tree">${roots}</div><p class="audit-empty-note">کاربرگ‌های A-70 تا A-73 و سرفصل‌های واقعی از موتور کاربرگ اصلی خوانده می‌شوند؛ حساب‌های فاقد اتصال در «نیازمند طبقه‌بندی» می‌مانند.</p></section>`;
  }
  function categoryOptions(selected='') {
    return baseCategories.filter(cat=>cat.id!=='tools'&&cat.id!=='position'&&cat.id!=='income'&&cat.id!=='comprehensive').map(cat=>`<option value="${esc(cat.id)}" ${cat.id===selected?'selected':''}>${esc(categoryPath(cat.id).join(' / '))}</option>`).join('');
  }
  function ensureDialogs() {
    if (!$('auditCreateWorkpaperDialog')) document.body.insertAdjacentHTML('beforeend', `<dialog id="auditCreateWorkpaperDialog" class="audit-dialog" aria-labelledby="auditCreateWorkpaperTitle"><form method="dialog" data-create-workpaper-form><header><h2 id="auditCreateWorkpaperTitle">ایجاد کاربرگ</h2><button type="button" data-dialog-close aria-label="بستن">×</button></header><p class="audit-dialog-note">کاربرگ سفارشی با شناسهٔ مستقل ساخته و همراه طبقه‌بندی و وضعیت در مرورگر همین پرونده ذخیره می‌شود.</p><label>عنوان کاربرگ<input name="title" maxlength="140" required placeholder="مثلاً سپرده‌های مسدودی"></label><label>طبقه‌بندی<select name="categoryId" required>${categoryOptions()}</select></label><label>هدف / شرح کاربرگ<textarea name="purpose" rows="3" maxlength="1200" placeholder="هدف رسیدگی یا دامنه کار"></textarea></label><p class="audit-form-error" role="alert"></p><footer><button type="button" class="audit-secondary" data-dialog-close>انصراف</button><button type="submit" class="audit-primary">ایجاد و بازکردن</button></footer></form></dialog>`);
    if (!$('auditCreateCategoryDialog')) document.body.insertAdjacentHTML('beforeend', `<dialog id="auditCreateCategoryDialog" class="audit-dialog" aria-labelledby="auditCreateCategoryTitle"><form method="dialog" data-create-category-form><header><h2 id="auditCreateCategoryTitle">افزودن زیرگروه</h2><button type="button" data-dialog-close aria-label="بستن">×</button></header><p class="audit-dialog-note">زیرگروه جدید به طبقه‌بندی همین پرونده اضافه می‌شود و در فرم ایجاد کاربرگ قابل انتخاب است.</p><label>گروه والد<select name="parentId" required>${categoryOptions()}</select></label><label>نام زیرگروه<input name="title" maxlength="100" required placeholder="عنوان زیرگروه"></label><p class="audit-form-error" role="alert"></p><footer><button type="button" class="audit-secondary" data-dialog-close>انصراف</button><button type="submit" class="audit-primary">افزودن زیرگروه</button></footer></form></dialog>`);
  }
  function addWorkpaperDialog() {
    buildCatalog(); ensureDialogs();
    const form=$('auditCreateWorkpaperDialog').querySelector('form');
    form.elements.categoryId.innerHTML=categoryOptions();
    form.querySelector('.audit-form-error').textContent='';
    $('auditCreateWorkpaperDialog').showModal();
    form.elements.title.focus();
  }
  function addCategoryDialog() {
    buildCatalog(); ensureDialogs();
    const form=$('auditCreateCategoryDialog').querySelector('form');
    form.elements.parentId.innerHTML=categoryOptions();
    form.querySelector('.audit-form-error').textContent='';
    $('auditCreateCategoryDialog').showModal(); form.elements.title.focus();
  }
  function saveCustomWorkpaper(form) {
    const title=String(form.elements.title.value||'').trim(), categoryId=form.elements.categoryId.value;
    if(!title||!baseCategories.some(cat=>cat.id===categoryId)){form.querySelector('.audit-form-error').textContent='عنوان و طبقه‌بندی معتبر لازم است.';return;}
    const item={id:stableId('custom-workpaper'),title,categoryId,purpose:String(form.elements.purpose.value||'').trim(),status:'notStarted',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),rows:[{id:stableId('row'),description:'',amount:'',reference:''}],notes:'',favorite:false};
    readCatalog().customWorkpapers.push(item); saveCatalog(); $('auditCreateWorkpaperDialog').close(); refreshSidebar(); openItem(item.id);
  }
  function saveCustomCategory(form) {
    const title=String(form.elements.title.value||'').trim(), parentId=form.elements.parentId.value;
    if(!title||!baseCategories.some(cat=>cat.id===parentId)){form.querySelector('.audit-form-error').textContent='نام و گروه والد را مشخص کنید.';return;}
    const current=readCatalog();
    if(baseCategories.some(cat=>cat.parentId===parentId&&normalize(cat.title)===normalize(title))){form.querySelector('.audit-form-error').textContent='زیرگروهی با این نام در گروه انتخاب‌شده وجود دارد.';return;}
    current.customCategories.push({id:stableId('custom-category'),title,parentId,kind:'custom'});
    saveCatalog(); $('auditCreateCategoryDialog').close(); refreshSidebar();
  }
  function customInteger(raw) {
    let text=String(raw||'').trim().replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[٬،,\s]/g,'');
    if(!text)return 0n;
    if(/^\(.*\)$/.test(text))text='-'+text.slice(1,-1);
    if(!/^[+-]?\d+$/.test(text))return null;
    try{return BigInt(text);}catch(_){return null;}
  }
  function customTotal(item) {
    let sum=0n;
    for(const row of item.rows||[]){const value=customInteger(row.amount);if(value===null)return {ok:false,value:0n};sum+=value;}
    return {ok:true,value:sum};
  }
  function renderCustomWorkpaper(id) {
    const host=$('auditCustomWorkspace'); if(!host)return;
    const item=readCatalog().customWorkpapers.find(row=>row.id===id); if(!item)return;
    buildCatalog();
    const path=categoryPath(item.categoryId).join(' / ');
    const rows=item.rows?.length?item.rows:[{id:stableId('row'),description:'',amount:'',reference:''}]; item.rows=rows;
    const total=customTotal(item);
    host.innerHTML=`<section class="audit-custom-paper" id="auditCustomPrint"><div class="audit-custom-toolbar"><button type="button" class="audit-secondary" data-product-view="dashboard">بازگشت به داشبورد</button><button type="button" class="audit-secondary" data-custom-print>چاپ / PDF</button><span role="status" data-custom-saved>${esc(uiStatus||'ذخیرهٔ خودکار در مرورگر')}</span></div><article class="audit-custom-document"><header><div><small>کاربرگ سفارشی · ${esc(item.id)}</small><h1>${esc(item.title)}</h1><p>${esc(String(cfg().company||'پرونده تعریف نشده'))} ${cfg().year?`· سال مالی ${esc(cfg().year)}`:''}</p><p class="audit-custom-path">طبقه‌بندی: ${esc(path)}</p></div><label>وضعیت رسیدگی<select data-custom-field="status">${statusValues.map(value=>`<option value="${value}" ${statusFor(item.id)===value?'selected':''}>${esc(statusLabels[value])}</option>`).join('')}</select></label></header><label class="audit-custom-label">هدف و دامنه<textarea data-custom-field="purpose" rows="2">${esc(item.purpose||'')}</textarea></label><div class="audit-custom-fields"><label>ارجاع کاربرگ<input data-custom-field="reference" value="${esc(item.reference||'')}"></label><label>طبقه‌بندی<select data-custom-field="categoryId">${categoryOptions(item.categoryId)}</select></label></div><div class="audit-custom-table-wrap"><table class="audit-custom-table"><thead><tr><th>ردیف</th><th>شرح</th><th>مبلغ (ریال)</th><th>عطف</th><th class="no-print">عملیات</th></tr></thead><tbody>${rows.map((row,index)=>`<tr data-custom-row="${esc(row.id)}"><td>${(index+1).toLocaleString('fa-IR')}</td><td><input data-row-field="description" value="${esc(row.description||'')}" aria-label="شرح ردیف ${index+1}"></td><td><input data-row-field="amount" inputmode="decimal" value="${esc(row.amount||'')}" aria-label="مبلغ ردیف ${index+1}"></td><td><input data-row-field="reference" value="${esc(row.reference||'')}" aria-label="عطف ردیف ${index+1}"></td><td class="no-print"><button type="button" class="audit-danger" data-remove-row="${esc(row.id)}" aria-label="حذف ردیف">حذف</button></td></tr>`).join('')}</tbody><tfoot><tr><th colspan="2">جمع</th><th data-custom-total>${total.ok?total.value.toLocaleString('fa-IR'):'نامعتبر'}</th><td colspan="2"></td></tr></tfoot></table><p data-custom-amount-error class="audit-form-error" role="status">${total.ok?'':'مبلغ باید عدد صحیح ریالی باشد؛ جمع نمایش داده نشده است.'}</p></div><div class="audit-custom-actions"><button type="button" class="audit-secondary" data-add-row>افزودن ردیف</button><button type="button" class="audit-primary" data-custom-save>ثبت تغییرات</button><button type="button" class="audit-secondary" data-custom-favorite>${readCatalog().favorites.includes(item.id)?'★ حذف از علاقه‌مندی‌ها':'☆ افزودن به علاقه‌مندی‌ها'}</button></div><label class="audit-custom-label">یادداشت حسابرس<textarea data-custom-field="notes" rows="4">${esc(item.notes||'')}</textarea></label><footer class="audit-custom-footer">این کاربرگ سفارشی با شناسهٔ یکتا در مرورگر همین پرونده ذخیره می‌شود. بررسی و تأیید حرفه‌ای با حسابرس است.</footer></article></section>`;
    renderProductHeading();
  }
  function findCustom(id) { return readCatalog().customWorkpapers.find(row=>row.id===id); }
  function persistCustomField(field, value) {
    const item=findCustom(activeCustomId); if(!item)return;
    if(field==='status'&&!statusLabels[value])return;
    if(field==='categoryId'&&!baseCategories.some(cat=>cat.id===value))return;
    item[field]=value; item.updatedAt=new Date().toISOString();
    if(field==='status')readCatalog().statuses[item.id]=value;
    saveCatalog();
    if(field==='categoryId') { renderCustomWorkpaper(item.id); refreshSidebar(); }
    else { const target=$('[data-custom-saved]'); if(target)target.textContent=uiStatus; }
    renderDashboard();
  }
  function customInput(event) {
    const host=$('auditCustomWorkspace'), item=findCustom(activeCustomId); if(!host||!item)return;
    const rowNode=event.target.closest('[data-custom-row]');
    if(rowNode){ const row=item.rows.find(current=>current.id===rowNode.dataset.customRow);const field=event.target.dataset.rowField;if(row&&field){row[field]=event.target.value;item.updatedAt=new Date().toISOString();saveCatalog();const total=customTotal(item);host.querySelector('[data-custom-total]').textContent=total.ok?total.value.toLocaleString('fa-IR'):'نامعتبر';host.querySelector('[data-custom-amount-error]').textContent=total.ok?'':'مبلغ باید عدد صحیح ریالی باشد؛ جمع نمایش داده نشده است.';host.querySelector('[data-custom-saved]').textContent=uiStatus;renderDashboard();}return;}
    const field=event.target.dataset.customField;if(field&&event.target.tagName!=='SELECT')persistCustomField(field,event.target.value);
  }
  function customChange(event) {
    const field=event.target.dataset.customField;if(field==='status'||field==='categoryId')persistCustomField(field,event.target.value);
  }
  function printCustom() {
    document.body.classList.add('audit-custom-printing');
    const restore=()=>document.body.classList.remove('audit-custom-printing');
    window.addEventListener('afterprint',restore,{once:true});
    try{window.print();}catch(_){restore();alert('پنجرهٔ چاپ در این مرورگر باز نشد.');}
    window.setTimeout(restore,2500);
  }
  function handleCustomClick(event) {
    const target=event.target.closest('[data-add-row],[data-remove-row],[data-custom-save],[data-custom-favorite],[data-custom-print]');
    if(!target)return;
    const item=findCustom(activeCustomId); if(!item)return;
    if(target.matches('[data-add-row]')){item.rows.push({id:stableId('row'),description:'',amount:'',reference:''});saveCatalog();renderCustomWorkpaper(item.id);return;}
    if(target.matches('[data-remove-row]')){if(item.rows.length<=1){alert('هر کاربرگ دست‌کم یک ردیف نگه می‌دارد.');return;}item.rows=item.rows.filter(row=>row.id!==target.dataset.removeRow);saveCatalog();renderCustomWorkpaper(item.id);return;}
    if(target.matches('[data-custom-save]')){item.updatedAt=new Date().toISOString();saveCatalog();const node=$('[data-custom-saved]');if(node)node.textContent='تغییرات ثبت شد؛ '+uiStatus;renderDashboard();return;}
    if(target.matches('[data-custom-favorite]')){toggleFavorite(item.id);renderCustomWorkpaper(item.id);return;}
    if(target.matches('[data-custom-print]'))printCustom();
  }
  function completeLogin(username='') {
    const shell=$('auditDesktopShell'), gate=$('auditAuthGate'), form=$('auditLoginForm');
    if(!shell||!gate)return;
    authUser=String(username||'').trim()||'حسابرس';
    window.__AUDIT_DISPLAY_NAME=authUser;
    cfg().prep=authUser;cfg().rev='';cfg().date=jalaliMonthYear();
    persistCaseMetadata();
    try{sessionStorage.setItem(AUTH_KEY,authUser);}catch(_){}
    gate.hidden=true; shell.hidden=false; document.body.classList.remove('audit-booting');
    if(form){form.querySelector('.audit-login-error').textContent='';form.querySelector('.audit-login-submit').disabled=false;}
    delete window.__HESABRASI_LOGIN_REQUESTED__;
    showView('dashboard'); renderProductHeading();
  }
  function signOut() {
    try{sessionStorage.removeItem(AUTH_KEY);}catch(_){}
    authUser=''; activeItemId=''; showView('dashboard');
    const shell=$('auditDesktopShell'),gate=$('auditAuthGate');if(shell)shell.hidden=true;if(gate){gate.hidden=false;gate.querySelector('[name=username]')?.focus();}
    document.body.classList.add('audit-booting');
  }
  function mountLogin() {
    const shell=$('auditDesktopShell'); if(!shell)return;
    shell.hidden=true;
    if(!$('auditAuthGate')) document.body.insertAdjacentHTML('beforeend', `<section id="auditAuthGate" dir="rtl"><div class="audit-login-backdrop"><div class="audit-login-layout"><aside class="audit-login-brand"><span class="audit-login-mark">H</span><span class="audit-eyebrow">HESABRASI · AUDIT WORKSPACE</span><h1>میز کار یکپارچهٔ حسابرسی</h1><p>پرونده‌ها، کاربرگ‌ها و مسیر رسیدگی را در یک فضای منظم دنبال کنید.</p><ul><li>مدیریت اطلاعات پرونده</li><li>دسترسی به کاربرگ‌ها</li><li>محیط مستقل و بدون سرور</li></ul></aside><main class="audit-login-panel"><span class="audit-login-eyebrow">ورود به نرم‌افزار</span><h2>خوش آمدید</h2><p>برای ورود، نام دلخواه را وارد کنید یا مستقیم ادامه دهید.</p><form id="auditLoginForm" novalidate><label>نام کاربری <span class="audit-field-optional">اختیاری</span><input name="username" autocomplete="username" placeholder="مثلاً حسابرس"></label><p class="audit-login-error" role="status" aria-live="polite"></p><button class="audit-login-submit" type="submit">تأیید و ورود <span aria-hidden="true">←</span></button></form><div class="audit-demo-hint"><small>ورود محلی و نمایشی است؛ نام کاربری اختیاری است و گذرواژه ندارد.</small></div></main></div></div></section>`);
    const gate=$('auditAuthGate'), form=$('auditLoginForm');
    form.addEventListener('submit',event=>{
      event.preventDefault();
      completeLogin(String(form.elements.username?.value||'').trim());
    });
    gate.hidden=false;
    try {
      const saved=sessionStorage.getItem(AUTH_KEY);
      if(saved){completeLogin(saved);return;}
    } catch(_) {}
    if(window.__HESABRASI_LOGIN_REQUESTED__){completeLogin(window.__HESABRASI_LOGIN_REQUESTED__.username||'');return;}
    document.body.classList.add('audit-booting');
    form.elements.username?.focus();
  }
  function injectStyles() {
    const style=document.createElement('style');style.id='audit-product-layer-style';style.textContent=`
      #auditDesktopShell[hidden]{display:none!important}body.audit-booting> :not(#auditAuthGate){visibility:hidden!important}#auditShellContent>.wrap[hidden]{display:none!important}#auditShellContent>#projectMeta[hidden]{display:none!important}#auditShellContent>#auditDashboard[hidden],#auditShellContent>#auditCatalogWorkspace[hidden],#auditShellContent>#auditCustomWorkspace[hidden]{display:none!important}
      #auditModuleNav>.audit-nav-home,#auditModuleNav>.audit-nav-section:not(.audit-product-section),#auditModuleNav>.audit-nav-bottom{display:none!important}
      #auditLoginForm input,#auditCustomWorkspace input,#auditCustomWorkspace textarea,#auditCustomWorkspace select,#auditCreateWorkpaperDialog input,#auditCreateWorkpaperDialog textarea,#auditCreateWorkpaperDialog select,#auditCreateCategoryDialog input,#auditCreateCategoryDialog select{font:inherit}
      #auditAuthGate{position:fixed;inset:0;z-index:100001;display:grid;place-items:center;min-height:100dvh;overflow:auto;padding:24px;background:#0d2527;color:#172a2c;font-family:inherit}.audit-login-backdrop{position:relative;display:grid;place-items:center;width:100%;min-height:calc(100dvh - 48px);overflow:hidden;border-radius:22px;background:radial-gradient(circle at 15% 18%,#1f5550 0,transparent 34%),linear-gradient(130deg,#102e30,#173f40 55%,#1b4b47)}.audit-login-orb{position:absolute;border:1px solid #a3ddd12b;border-radius:50%;pointer-events:none}.audit-login-orb-a{width:520px;height:520px;left:-160px;top:-230px}.audit-login-orb-b{width:420px;height:420px;right:-120px;bottom:-250px}.audit-login-layout{position:relative;display:grid;grid-template-columns:minmax(250px,1fr) minmax(320px,420px);gap:clamp(24px,6vw,76px);align-items:center;width:min(100%,1000px);padding:clamp(24px,5vw,66px)}.audit-login-brand{color:#eef7f4}.audit-login-mark{display:grid;place-items:center;width:54px;height:54px;margin-bottom:32px;border:1px solid #b0ddd35c;border-radius:15px;background:#ffffff0d;color:#c0e9de;font-size:24px;font-weight:800}.audit-login-eyebrow,.audit-eyebrow{color:#6faaa1;font-size:11px;font-weight:800;letter-spacing:.06em}.audit-login-brand .audit-eyebrow{color:#b6d8d0}.audit-login-brand h1{max-width:480px;margin:15px 0;font-size:clamp(25px,4vw,40px);line-height:1.5}.audit-login-brand p{max-width:470px;color:#c6dcd7;line-height:2}.audit-login-brand ul{display:grid;gap:10px;margin:24px 0 0;padding:0;list-style:none;color:#d0e4df;font-size:13px}.audit-login-brand li:before{content:'✓';margin-inline-end:10px;color:#88c7b6}.audit-login-panel{padding:clamp(24px,4vw,40px);border:1px solid #ffffffc2;border-radius:16px;background:#ffffff;color:#20383a;box-shadow:0 28px 70px #06171955}.audit-login-panel h2{margin:7px 0;font-size:25px}.audit-login-panel>p{margin:0 0 24px;color:#667a7c;font-size:13px;line-height:1.8}.audit-login-panel form{display:grid;gap:16px}.audit-login-panel form>label{display:grid;gap:7px;color:#40575a;font-size:12px;font-weight:700}.audit-login-panel input{box-sizing:border-box;width:100%;min-height:44px;padding:10px 12px;border:1px solid #d6e1e0;border-radius:7px;background:#fbfdfd;color:#20383a;outline:none}.audit-login-panel input:focus{border-color:#258378;box-shadow:0 0 0 3px #2583781c}.audit-password-wrap{position:relative;display:block}.audit-password-wrap input{padding-inline-end:48px}.audit-password-wrap button{position:absolute;inset-inline-end:5px;top:5px;width:36px;height:34px;border:0;border-radius:5px;background:transparent;color:#68817f;cursor:pointer}.audit-login-error{min-height:20px;margin:0;color:#a33a34;font-size:12px}.audit-login-submit,.audit-primary{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:44px;padding:9px 15px;border:1px solid #176c64;border-radius:7px;background:#176c64;color:#fff;font:inherit;font-size:13px;font-weight:750;cursor:pointer}.audit-login-submit:hover,.audit-primary:hover{background:#10564f}.audit-demo-hint{display:grid;gap:5px;margin-top:22px;padding:12px;border:1px solid #e2eae9;border-radius:7px;background:#f6f9f8;color:#586f70;font-size:11px}.audit-demo-hint b{color:#2f4c4d}.audit-demo-hint code{direction:ltr;unicode-bidi:isolate;color:#175d59}.audit-demo-hint small{line-height:1.7;color:#788a8b}
      #auditDashboard{max-width:1320px;margin:0 auto;padding:16px 4px 28px}.audit-dashboard-wrap{display:grid;gap:14px}.audit-welcome{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:19px 22px;border:1px solid var(--desk-line);border-radius:10px;background:linear-gradient(120deg,var(--panel,#fff),#edf5f3)}.audit-welcome h1{margin:4px 0;font-size:21px;color:var(--desk-ink)}.audit-welcome p{margin:0;color:var(--muted);font-size:11px}.audit-case-status{display:flex;align-items:center;gap:9px;max-width:330px;padding:10px 12px;border:1px solid var(--desk-line);border-radius:8px;background:var(--panel,#fff)}.audit-case-status .audit-status-dot{flex:none}.audit-case-status.is-pending .audit-status-dot{background:#d39432}.audit-case-status>div{display:grid;gap:3px}.audit-case-status b{font-size:11px}.audit-case-status small{color:var(--muted);font-size:9px;line-height:1.6}.audit-dashboard-case{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border:1px solid var(--desk-line);border-radius:8px;background:var(--panel,#fff)}.audit-dashboard-case>div{display:grid;gap:3px}.audit-dashboard-case small,.audit-dashboard-case span{color:var(--muted);font-size:9px}.audit-dashboard-case b{font-size:12px}.audit-secondary,.audit-danger{min-height:34px;padding:6px 10px;border:1px solid var(--desk-line);border-radius:6px;background:var(--panel,#fff);color:var(--desk-ink);font:inherit;font-size:10px;cursor:pointer}.audit-secondary:hover{border-color:#8cb8b2;color:var(--desk-jade)}.audit-danger{border-color:#e2c2bf;color:#9d3f39}.audit-metrics{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:9px}.audit-metric{display:grid;gap:3px;min-height:78px;padding:11px 13px;border:1px solid var(--desk-line);border-radius:8px;background:var(--panel,#fff)}.audit-metric small{color:var(--muted);font-size:9px}.audit-metric strong{color:var(--desk-ink);font-size:20px;font-variant-numeric:tabular-nums}.audit-metric span{color:var(--muted);font-size:8px;line-height:1.5}.audit-dashboard-grid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(260px,.7fr);gap:12px}.audit-panel{min-width:0;padding:15px;border:1px solid var(--desk-line);border-radius:8px;background:var(--panel,#fff)}.audit-panel-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:10px}.audit-panel-heading h2{margin:0;font-size:13px}.audit-panel-heading p{margin:4px 0 0;color:var(--muted);font-size:9px}.audit-link-button{border:0;background:transparent;color:var(--desk-jade);font:inherit;font-size:9px;cursor:pointer}.audit-quick-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.audit-quick-card{display:grid;grid-template-columns:28px 1fr;grid-template-rows:auto auto;align-items:center;column-gap:7px;min-height:51px;padding:8px;border:1px solid var(--desk-line);border-radius:7px;background:var(--panel,#fff);color:var(--desk-ink);text-align:right;font:inherit;cursor:pointer}.audit-quick-card>span{grid-row:1/3;display:grid;place-items:center;width:27px;height:27px;border-radius:6px;background:#e7f2f0;color:var(--desk-jade);font-size:15px}.audit-quick-card b{font-size:10px}.audit-quick-card small{color:var(--muted);font-size:8px}.audit-quick-card:hover:not(:disabled){border-color:#9ac4be}.audit-quick-card:disabled{opacity:.55;cursor:not-allowed}.audit-recent-list{display:grid;gap:4px}.audit-recent-row{display:flex;justify-content:space-between;gap:10px;padding:8px;border:0;border-bottom:1px solid #edf1f1;background:transparent;color:var(--desk-ink);text-align:right;font:inherit;font-size:9px;cursor:pointer}.audit-recent-row small{flex:none;color:var(--muted)}.audit-empty-note{margin:8px 0;padding:10px;border:1px dashed var(--desk-line);border-radius:6px;color:var(--muted);font-size:9px;line-height:1.8}.audit-dashboard-footnote{margin:0;color:var(--muted);font-size:8px}.audit-page-title-main{align-items:center}.audit-breadcrumb{margin-top:3px;color:var(--muted);font-size:8px}.audit-heading-tools{display:flex;align-items:center;gap:8px}.audit-heading-status{display:flex;align-items:center;gap:7px;color:var(--muted);font-size:9px}.audit-heading-status select{max-width:140px;min-height:30px;padding:4px 7px;border:1px solid var(--desk-line);border-radius:5px;background:var(--panel,#fff);color:var(--ink);font:inherit}
      .audit-product-nav{display:flex;flex-direction:column;gap:7px;min-height:0}.audit-product-controls{display:grid;gap:6px}.audit-global-search-label{display:grid;gap:4px;color:var(--muted);font-size:8px}.audit-global-search-label input{box-sizing:border-box;width:100%;min-height:32px;padding:6px 8px;border:1px solid var(--desk-line);border-radius:6px;background:var(--bg,#fff);color:var(--ink);font:inherit;font-size:9px}.audit-product-actions{display:flex;gap:5px}.audit-product-actions button{flex:1;min-height:29px;padding:4px;border:1px solid var(--desk-line);border-radius:5px;background:var(--panel,#fff);color:var(--desk-jade);font:inherit;font-size:8px;cursor:pointer}.audit-product-dashboard,.audit-nav-shortcut{display:flex;align-items:center;gap:7px;width:100%;min-height:29px;padding:5px 7px;border:0;border-radius:5px;background:transparent;color:#506267;text-align:right;font:inherit;font-size:9px;cursor:pointer}.audit-product-dashboard.is-active,.audit-nav-shortcut.is-active{background:#e7f2f0;color:#176b62;font-weight:750}.audit-product-section{border-top:1px solid #edf1f1}.audit-product-section>summary{position:relative;padding:8px 20px 6px 4px;color:#627679;font-size:9px;font-weight:800;cursor:pointer;list-style:none}.audit-product-section>summary::-webkit-details-marker{display:none}.audit-product-section>summary:before{content:'›';position:absolute;right:5px;top:6px;color:#19766d;font-size:13px;transition:transform .12s}.audit-product-section[open]>summary:before{transform:rotate(90deg)}.audit-product-section-body{display:grid;gap:3px;padding:0 12px 7px 2px}.audit-product-section-body>small{color:var(--muted);font-size:8px;line-height:1.6}.audit-tree-toolbar{display:flex;justify-content:space-between;gap:8px;align-items:center;padding-top:4px;border-top:1px solid #edf1f1}.audit-tree-toolbar b{font-size:9px}.audit-tree-toolbar span{color:var(--muted);font-size:8px}.audit-product-tree{max-height:min(46vh,530px);overflow:auto;padding-inline-end:2px}.audit-tree-category{margin:2px 0;border-inline-start:1px solid #e4eceb}.audit-tree-category>summary{display:flex;align-items:center;justify-content:space-between;gap:7px;padding:5px 5px 5px 2px;color:#52696c;font-size:8px;font-weight:750;cursor:pointer;list-style:none}.audit-tree-category>summary::-webkit-details-marker{display:none}.audit-tree-category>summary:before{content:'›';color:#198276;font-size:12px}.audit-tree-category[open]>summary:before{transform:rotate(90deg)}.audit-tree-category>summary span{margin-inline-start:auto;color:#91a09f;font-size:7px}.audit-tree-children{padding-inline-start:7px}.audit-tree-item{display:flex;align-items:stretch;gap:1px;margin:1px 0}.audit-tree-item[hidden],.audit-tree-category[hidden]{display:none!important}.audit-tree-open{display:grid;flex:1;min-width:0;gap:1px;padding:4px 5px;border:0;border-radius:4px;background:transparent;color:#4c6265;text-align:right;font:inherit;cursor:pointer}.audit-tree-open b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:8px;font-weight:600}.audit-tree-open small,.audit-tree-kind{color:#879694;font-size:7px}.audit-tree-open:hover:not(:disabled){background:#eff6f4;color:var(--desk-jade)}.audit-tree-open:disabled{opacity:.45;cursor:not-allowed}.audit-tree-favorite{flex:none;width:26px;border:0;border-radius:4px;background:transparent;color:#93a2a0;cursor:pointer}.audit-tree-favorite.is-favorite{color:#c78a21}.audit-nav-shortcut{justify-content:flex-start;min-height:26px;padding-inline:6px;font-size:8px}.audit-nav-shortcut:disabled{opacity:.5;cursor:not-allowed}.audit-nav-shortcut:hover:not(:disabled){background:#eff6f4}.audit-product-footer{display:grid;gap:5px;margin-top:auto;padding:8px 3px 0;border-top:1px solid var(--desk-line);color:var(--muted);font-size:8px}.audit-product-footer button{align-self:start;border:0;background:transparent;color:#8a5550;font:inherit;font-size:8px;cursor:pointer}.audit-nav-empty{padding:5px;color:var(--muted)}
      #auditCatalogWorkspace,#auditCustomWorkspace{max-width:1320px;margin:0 auto;padding:14px 4px 28px}.audit-catalog-page>.audit-product-tree{max-height:none}.audit-dialog{width:min(520px,calc(100vw - 28px));max-width:none;max-height:85dvh;padding:0;border:1px solid var(--desk-line);border-radius:10px;background:var(--panel,#fff);color:var(--ink);box-shadow:0 20px 70px #10252644}.audit-dialog::backdrop{background:#10252688;backdrop-filter:blur(2px)}.audit-dialog form{display:grid;gap:12px;padding:20px}.audit-dialog header,.audit-dialog footer{display:flex;align-items:center;justify-content:space-between;gap:8px}.audit-dialog h2{margin:0;font-size:16px}.audit-dialog header button{width:34px;height:34px;border:0;border-radius:5px;background:var(--desk-surface);color:var(--ink);font-size:19px;cursor:pointer}.audit-dialog label{display:grid;gap:6px;color:var(--muted);font-size:10px}.audit-dialog input,.audit-dialog select,.audit-dialog textarea{box-sizing:border-box;width:100%;min-height:37px;padding:8px;border:1px solid var(--desk-line);border-radius:5px;background:var(--bg,#fff);color:var(--ink)}.audit-dialog textarea{resize:vertical}.audit-dialog-note{margin:0;color:var(--muted);font-size:9px;line-height:1.8}.audit-dialog footer{justify-content:flex-start;padding-top:7px}.audit-form-error{min-height:18px;margin:0;color:#a33a34;font-size:9px}.audit-custom-paper{display:grid;gap:11px}.audit-custom-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.audit-custom-toolbar [role=status]{margin-inline-start:auto;color:var(--muted);font-size:9px}.audit-custom-document{padding:22px;border:1px solid var(--desk-line);border-radius:8px;background:var(--panel,#fff)}.audit-custom-document>header{display:flex;justify-content:space-between;gap:18px;padding-bottom:14px;border-bottom:2px solid #2c4e4d}.audit-custom-document h1{margin:4px 0;font-size:19px}.audit-custom-document header small,.audit-custom-document header p,.audit-custom-path{color:var(--muted);font-size:9px}.audit-custom-document>header>label{display:grid;align-content:start;gap:5px;color:var(--muted);font-size:9px}.audit-custom-document select,.audit-custom-document input,.audit-custom-document textarea{box-sizing:border-box;max-width:100%;min-height:32px;padding:6px;border:1px solid var(--desk-line);border-radius:4px;background:var(--bg,#fff);color:var(--ink);font:inherit;font-size:10px}.audit-custom-document textarea{width:100%;resize:vertical}.audit-custom-label{display:grid;gap:5px;margin:11px 0;color:var(--muted);font-size:9px}.audit-custom-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.audit-custom-fields label{display:grid;gap:5px;color:var(--muted);font-size:9px}.audit-custom-table-wrap{overflow:auto;margin-top:12px}.audit-custom-table{width:100%;border-collapse:collapse;font-size:10px}.audit-custom-table th,.audit-custom-table td{padding:6px;border:1px solid var(--desk-line);text-align:center}.audit-custom-table th{background:#edf4f2;color:#3b5556}.audit-custom-table td input{width:100%;min-width:70px}.audit-custom-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.audit-custom-footer{padding-top:10px;border-top:1px solid var(--desk-line);color:var(--muted);font-size:8px}.audit-product-nav :focus-visible,.audit-dashboard-wrap :focus-visible,.audit-dialog :focus-visible,.audit-custom-document :focus-visible{outline:2px solid #23867b;outline-offset:2px}
      @media(max-width:900px){.audit-login-layout{grid-template-columns:1fr;max-width:510px;gap:18px}.audit-login-brand{display:none}.audit-metrics{grid-template-columns:repeat(3,minmax(0,1fr))}.audit-dashboard-grid{grid-template-columns:1fr}.audit-product-tree{max-height:36vh}}
      @media(max-width:600px){#auditAuthGate{padding:0}.audit-login-backdrop{min-height:100dvh;border-radius:0}.audit-login-layout{padding:18px}.audit-login-panel{padding:23px 19px}.audit-welcome{align-items:stretch;flex-direction:column;padding:15px}.audit-welcome h1{font-size:18px}.audit-case-status{max-width:none}.audit-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.audit-metric{min-height:70px}.audit-dashboard-case{align-items:flex-start;flex-direction:column}.audit-dashboard-grid{grid-template-columns:1fr}.audit-quick-grid{grid-template-columns:1fr 1fr}.audit-panel{padding:11px}.audit-panel-heading{flex-direction:column}.audit-custom-document{padding:13px}.audit-custom-document>header{flex-direction:column}.audit-custom-fields{grid-template-columns:1fr}.audit-heading-tools{max-width:50%}.audit-heading-status{align-items:flex-start;flex-direction:column}.audit-product-tree{max-height:34vh}}
      @media print{body.audit-custom-printing>*{visibility:hidden!important}body.audit-custom-printing #auditDesktopShell,body.audit-custom-printing #auditShellMain,body.audit-custom-printing #auditShellContent,body.audit-custom-printing #auditCustomWorkspace,body.audit-custom-printing #auditCustomPrint{visibility:visible!important;position:static!important;display:block!important;overflow:visible!important;height:auto!important;max-height:none!important;background:#fff!important;color:#000!important}body.audit-custom-printing #auditShellHeader,body.audit-custom-printing #auditModuleNav,body.audit-custom-printing #auditPageHeading,body.audit-custom-printing #auditStatusBar,body.audit-custom-printing .audit-custom-toolbar,body.audit-custom-printing .no-print{display:none!important}body.audit-custom-printing #auditDesktopShell{position:static!important;inset:auto!important;width:auto!important;height:auto!important}body.audit-custom-printing #auditShellMain{display:block!important}body.audit-custom-printing #auditShellContent{padding:0!important}body.audit-custom-printing #auditCustomWorkspace{padding:0!important}body.audit-custom-printing .audit-custom-document{border:0!important;border-radius:0!important;box-shadow:none!important;padding:12mm!important}body.audit-custom-printing .audit-custom-document *{color:#000!important}body.audit-custom-printing .audit-custom-document textarea,body.audit-custom-printing .audit-custom-document input,body.audit-custom-printing .audit-custom-document select{border:0!important;background:transparent!important;resize:none!important;appearance:none!important}body.audit-custom-printing .audit-custom-table th{background:#e9eeee!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
      :root[data-theme="dark"] .audit-dashboard-case,:root[data-theme="dark"] .audit-metric,:root[data-theme="dark"] .audit-panel,:root[data-theme="dark"] .audit-custom-document{background:#202d2c;border-color:#40504d;color:#e7efed}:root[data-theme="dark"] .audit-welcome{background:#223a37;border-color:#40504d}:root[data-theme="dark"] .audit-tree-category>summary,:root[data-theme="dark"] .audit-tree-open{color:#c0d3d0}:root[data-theme="dark"] .audit-tree-category{border-color:#40504d}:root[data-theme="dark"] .audit-product-section{border-color:#40504d}
    `; document.head.appendChild(style);
  }
  function buildDashboardAndViews() {
    const content=$('auditShellContent'); if(!content)return;
    if(!$('auditDashboard')) {const dashboard=document.createElement('section');dashboard.id='auditDashboard';dashboard.setAttribute('aria-label','داشبورد حسابرسی');content.prepend(dashboard);}
    if(!$('auditCatalogWorkspace')) {const catalog=document.createElement('section');catalog.id='auditCatalogWorkspace';catalog.hidden=true;catalog.setAttribute('aria-label','طبقه‌بندی کاربرگ‌ها');content.append(catalog);}
    if(!$('auditCustomWorkspace')) {const custom=document.createElement('section');custom.id='auditCustomWorkspace';custom.hidden=true;custom.setAttribute('aria-label','کاربرگ سفارشی');content.append(custom);}
    if(!$('auditAIWorkspace')) {const ai=document.createElement('section');ai.id='auditAIWorkspace';ai.hidden=true;ai.setAttribute('aria-label','هوش مصنوعی');content.append(ai);}
    if(!$('auditDeveloperWorkspace')) {const developer=document.createElement('section');developer.id='auditDeveloperWorkspace';developer.hidden=true;developer.setAttribute('aria-label','کاربرگ توسعه‌دهنده');content.append(developer);}
    const meta=$('projectMeta'), wrap=content.querySelector('.wrap'); if(meta)meta.hidden=true; if(wrap)wrap.hidden=true;
    document.body.classList.remove('meta-stage-active');
  }
  function renderCatalogOnPage() {
    if(activeView!=='catalog')return;
    renderCatalogPage();
  }
  function renderWorkspaceTabs() {
    const host=$('auditGlobalTabs');if(!host)return;
    host.innerHTML=workspaceTabs.map(tab=>`<div class="audit-doc-tab ${tab.key===activeTabKey?'is-active':''}" data-product-tab="${esc(tab.key)}"><button type="button" class="audit-doc-tab-open" data-product-tab-open="${esc(tab.key)}" ${tab.key===activeTabKey?'aria-current="page"':''} title="${esc(tab.label)}"><span class="audit-tab-mark" aria-hidden="true">▤</span><span class="audit-doc-tab-title">${esc(tab.label)}</span></button><button type="button" class="audit-doc-tab-close" data-product-tab-close="${esc(tab.key)}" aria-label="بستن زبانهٔ ${esc(tab.label)}">×</button></div>`).join('');
  }
  function addWorkspaceTab(tab) {
    let existing=workspaceTabs.find(row=>row.key===tab.key);
    if(!existing){existing={...tab};workspaceTabs.push(existing);}else Object.assign(existing,tab);
    activeTabKey=existing.key;renderWorkspaceTabs();return existing;
  }
  function renderCaseUpload() {
    const original=entry().phase;ENTRY.phase='upload';renderModuleHome();ENTRY.phase=original;paint();
  }
  function activateWorkspaceTab(key) {
    const tab=workspaceTabs.find(row=>row.key===key);if(!tab)return;
    activeTabKey=key;renderWorkspaceTabs();
    if(tab.view==='dashboard'){activeItemId='';showView('dashboard');}
    else if(tab.view==='files'){showView('files');CUR_MODULE='home';renderCaseUpload();}
    else if(tab.view==='ai'){showView('ai');renderAIWorkspace();}
    else if(tab.view==='catalog'){showView('catalog');renderCatalogPage();}
    else if(tab.view==='custom'){activeCustomId=tab.itemId;activeItemId=tab.itemId;renderCustomWorkpaper(tab.itemId);showView('custom');}
    else if(tab.view==='core'){const item=itemById(tab.itemId);if(item)openCoreWorkpaper(item);else if(tab.moduleId){showView('core');gotoModule(tab.moduleId,tab.step);}}
    renderProductHeading();
  }
  function closeWorkspaceTab(key) {
    const index=workspaceTabs.findIndex(row=>row.key===key);if(index<0)return;
    const wasActive=activeTabKey===key;workspaceTabs.splice(index,1);
    if(!workspaceTabs.length)workspaceTabs.push({key:'view:dashboard',label:'داشبورد',view:'dashboard'});
    if(wasActive){const fallback=workspaceTabs[Math.max(0,index-1)]||workspaceTabs[0];activateWorkspaceTab(fallback.key);}
    else renderWorkspaceTabs();
  }
  function navigateProductView(view,label,key=`view:${view}`) {
    addWorkspaceTab({key,label,view});activateWorkspaceTab(key);
  }
  function syncModuleTab(module,step) {
    if(activeView!=='core')return;
    const tab=workspaceTabs.find(row=>row.key===activeTabKey);if(!tab)return;
    tab.moduleId=module;tab.step=String(step??'');
    const custom=itemById(tab.itemId);
    const mod=modules().find(row=>row.id===module);
    const stepTitle=(moduleSteps()[module]||[]).find(row=>String(row.n)===String(step))?.title;
    tab.label=custom?.title||((mod?.name||'کاربرگ')+(stepTitle?' · '+stepTitle:''));
    renderWorkspaceTabs();
  }
  function handleWorkspaceTabClick(event) {
    const close=event.target.closest('[data-product-tab-close]'),open=event.target.closest('[data-product-tab-open]');
    if(close){event.preventDefault();event.stopPropagation();closeWorkspaceTab(close.dataset.productTabClose);return;}
    if(open){event.preventDefault();event.stopPropagation();activateWorkspaceTab(open.dataset.productTabOpen);}
  }
  function handleAppNav(event) {
    const target=event.target.closest('[data-product-view],[data-catalog-open],[data-catalog-favorite],[data-demo-logout]');
    if(!target)return;
    if(target.matches('[data-product-view]')){
      const view=target.dataset.productView;
      if(view==='dashboard'){activeItemId='';navigateProductView('dashboard','داشبورد');}
      else if(view==='catalog'){activeItemId='';navigateProductView('catalog','طبقه‌بندی کاربرگ‌ها');renderCatalogPage();}
      else if(view==='details'||view==='files'){
        returnView=activeView==='details'?'dashboard':activeView;
        if(returnView==='core'||returnView==='custom'||returnView==='files')returnView='dashboard';
        document.body.classList.remove('meta-stage-active');navigateProductView('files','مدیریت پرونده / بارگذاری فایل‌های اکسل');
        CUR_MODULE='home';renderCaseUpload();drawer(false);
      }
      else if(view==='ai'){navigateProductView('ai','هوش مصنوعی');renderAIWorkspace();}
      renderProductHeading();
      return;
    }
    if(target.matches('[data-catalog-open]')){openItem(target.dataset.catalogOpen);return;}
    if(target.matches('[data-catalog-favorite]')){toggleFavorite(target.dataset.catalogFavorite);return;}
    if(target.matches('[data-demo-logout]')){signOut();return;}
  }
  function installDelegates() {
    const nav=$('auditModuleNav'); if(nav)nav.addEventListener('click',handleAppNav);
    $('auditGlobalTabs')?.addEventListener('click',handleWorkspaceTabClick);
    const dashboard=$('auditShellContent'); if(dashboard)dashboard.addEventListener('click',event=>{
      if(event.target.closest('[data-product-view],[data-catalog-open],[data-catalog-favorite]'))handleAppNav(event);
    });
    document.addEventListener('change',event=>{
      const status=event.target.closest('[data-item-status]'); if(status){setStatus(status.dataset.itemStatus,status.value);renderProductHeading();renderDashboard();refreshSidebar();return;}
      if(event.target.closest('#auditCustomWorkspace'))customChange(event);
    });
    document.addEventListener('input',event=>{if(event.target.closest('#auditCustomWorkspace'))customInput(event);if(event.target.matches('[data-project-cfg]')){persistCaseMetadata();setTimeout(()=>{buildCatalog();renderDashboard();refreshSidebar();renderProductHeading();},0);}});
    const custom=$('auditCustomWorkspace'); if(custom){custom.addEventListener('click',handleCustomClick);}
    document.addEventListener('click',event=>{
      if(event.target.closest('[data-dialog-close]')){event.target.closest('dialog')?.close();return;}
      if(event.target.closest('#metaContinue')){persistCaseMetadata();detectLedgerPeriod();returnView='files';document.body.classList.remove('meta-stage-active');showView('files');renderProductHeading();}
      if(event.target.closest('#yearFilesContinue'))setTimeout(()=>{if(entry().phase==='ready'){navigateProductView('dashboard','داشبورد');activeItemId='';}},0);
    });
    document.addEventListener('audit-import-confirmed',()=>setTimeout(()=>{buildCatalog();renderDashboard();refreshSidebar();detectLedgerPeriod();renderCaseStatus();},0));
    document.addEventListener('audit-shared-years-changed',()=>{renderDashboard();});
    window.addEventListener('hesabrasi-catalog-updated',()=>{buildCatalog();renderDashboard();renderProductHeading();});
    window.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&$('auditAuthGate')?.hidden){event.preventDefault();$('auditModuleNav')?.querySelector('[data-catalog-search]')?.focus();}});
    $('auditNavBackdrop')?.addEventListener('click',()=>{navOpen=false;});
  }
  function patchDialogForms() {
    document.addEventListener('click',event=>{
      if(event.target.closest('[data-dialog-close]'))event.target.closest('dialog')?.close();
    });
  }
  function registerDeveloperCategory(definition) {
    const id=String(definition?.id||''),title=String(definition?.title||'').trim(),parentId=String(definition?.parentId||'');
    if(!/^dev-category:[A-Za-z0-9][A-Za-z0-9._:-]{1,90}$/.test(id)||!title||!parentId)throw new Error('شناسهٔ پایدار، عنوان و شناسهٔ والد لازم است.');
    if(developerCategories.has(id)||baseCategories.some(cat=>cat.id===id))throw new Error('شناسهٔ دسته‌بندی تکراری است.');
    buildCatalog();if(!baseCategories.some(cat=>cat.id===parentId))throw new Error('شناسهٔ والد در طبقه‌بندی موجود پیدا نشد.');
    developerCategories.set(id,{id,title,parentId,kind:'developer-category'});buildCatalog();refreshSidebar();return id;
  }
  function registerDeveloperWorkpaper(definition) {
    const id=String(definition?.id||''),title=String(definition?.title||'').trim(),categoryId=String(definition?.categoryId||'');
    if(!/^dev-workpaper:[A-Za-z0-9][A-Za-z0-9._:-]{1,90}$/.test(id)||!title||!categoryId)throw new Error('شناسهٔ پایدار، عنوان و شناسهٔ دسته‌بندی لازم است.');
    if(developerWorkpapers.has(id)||catalogItems.some(item=>item.id===id))throw new Error('شناسهٔ کاربرگ تکراری است.');
    buildCatalog();if(!baseCategories.some(cat=>cat.id===categoryId))throw new Error('شناسهٔ دسته‌بندی در درخت موجود پیدا نشد.');
    if(typeof definition.open!=='function'&&!modules().some(module=>module.id===definition.moduleId))throw new Error('برای کاربرگ، تابع بازکردن یا شناسهٔ ماژول معتبر لازم است.')
    const item={id,title,categoryId,description:String(definition.description||''),code:String(definition.code||id),moduleId:definition.moduleId||'',step:definition.step||undefined,open:typeof definition.open==='function'?definition.open:null};
    developerWorkpapers.set(id,item);buildCatalog();refreshSidebar();window.dispatchEvent(new CustomEvent('hesabrasi-developer-workpapers-updated',{detail:{id}}));return id;
  }
  function installDeveloperRegistry() {
    window.HesabrasiWorkpaperRegistry=Object.freeze({
      registerCategory:registerDeveloperCategory,
      registerWorkpaper:registerDeveloperWorkpaper,
      list:()=>[...developerWorkpapers.values()].map(({open,...item})=>({...item}))
    });
  }
  function init() {
    window.__HESABRASI_TABS_OVERRIDE__=true;
    restoreCaseMetadata(); injectStyles(); buildDashboardAndViews(); buildCatalog();
    installDelegates(); mountLogin();
    ensureProductNav(); renderDashboard(); renderProductHeading(); renderWorkspaceTabs();
    detectLedgerPeriod();
    if(window.__HESABRASI_LOGIN_REQUESTED__)completeLogin(window.__HESABRASI_LOGIN_REQUESTED__.username||'');
    const root=$('auditModuleNav');
    if(root){const observer=new MutationObserver(()=>{buildCatalog();ensureProductNav();});observer.observe(root,{childList:true,subtree:false});}
    const head=$('auditPageHeading'); if(head){const observer=new MutationObserver(()=>renderProductHeading());observer.observe(head,{childList:true,subtree:true});}
    const baseGoto=gotoModule;gotoModule=function(module,step){const result=baseGoto(module,step);syncModuleTab(module,step??CUR_STEP);return result;};
    const baseStep=gotoStep;gotoStep=function(step){const result=baseStep(step);syncModuleTab(CUR_MODULE,step);return result;};
    const content=$('auditShellContent');if(content){const observer=new MutationObserver(()=>{if(activeView==='core')renderProductHeading();});observer.observe(content,{childList:true,subtree:true});}
    window.addEventListener('resize',()=>{});
  }
  try { init(); installDeveloperRegistry(); installAIWorkspace(); window.HesabrasiCaseMetadata={detect:detectLedgerPeriod,monthYear:jalaliMonthYear}; window.__HESABRASI_PRODUCT_LAYER_READY__=true; } catch (error) { window.__HESABRASI_PRODUCT_LAYER_ERROR__=String(error?.stack||error); console.error('Product shell initialization failed',error); }
})();
