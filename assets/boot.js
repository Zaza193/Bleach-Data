(() => {
    'use strict';
const version="82fac1a70faf260",bundles={"en": ["data/evidence-en-0.js", "data/evidence-en-1.js", "data/evidence-en-2.js", "data/evidence-en-3.js"], "ja": ["data/evidence-ja-0.js", "data/evidence-ja-1.js", "data/evidence-ja-2.js", "data/evidence-ja-3.js"]};

    async function prepareCache(){
      if(!navigator.serviceWorker||location.protocol==="file:")return;
      try{
        const reg=await navigator.serviceWorker.register("./ml-cache.js",{updateViaCache:"none"});
        await Promise.race([navigator.serviceWorker.ready,new Promise(resolve=>setTimeout(resolve,3000))]);
        const worker=reg.active;
        if(!worker)return;
        await new Promise(resolve=>{
          const channel=new MessageChannel();channel.port1.onmessage=resolve;
          setTimeout(resolve,5000);
          worker.postMessage({version,page:location.pathname.split('/').pop()},[channel.port2]);
        });
      }catch(e){console.warn(e)}
    }
    const parts=Array.from({length:8},(_,i)=>'data/part-0'+(i+1)+'.js?v=14');
    const scripts=['assets/reader.js','assets/supplement.js?v=16'];
    const bar=document.getElementById('pages-status');
    const status=document.getElementById('pages-loading');
    const retry=document.getElementById('pages-retry');
    const nav=document.querySelector('.nav');
    let ready=false, pending, selected;
    function announce(message) {status.textContent=message;bar.hidden=false;}
    function loadScript(path) {
      return new Promise((resolve,reject)=>{
        path=path.split("?")[0]+"?v="+version;
        const script=document.createElement('script');
        script.src=path;script.onload=resolve;script.onerror=()=>reject(Error('Could not load '+path));
        document.head.append(script);
      });
    }
    function decompress(body) {
      return new Response(body.pipeThrough(new DecompressionStream('gzip'))).json();
    }
    function decodePart(part) {
      if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(part);
      const binary=atob(part);
      const bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      return bytes;
    }
    function showFailure(error) {
      console.error(error);
      announce('Не удалось загрузить базу Bleach Daten.');
      retry.hidden=false;
    }
    function full(target) {
      if(target) selected=target;
      if(pending||ready)return;
      announce(({ru:"Загружаем все разделы базы…",en:"Loading all sections…",ja:"全セクションを読み込んでいます…"})[window.mlLang]);
      retry.hidden=true;
      pending=(async()=>{
        window.mangaLexChunks=[];
        await prepareCache();
        const language=window.mlLang;
        window.mlPacked=[];
        const extras=language==="ru"?[]:["data/local-"+language+".js",...bundles[language],...(language==="en"?["assets/source-en.js","data/source-en-data.js"]:[])];
        await Promise.all([...parts,...extras].map(loadScript));
        const chunks=parts.map((_,i)=>decodePart(window.mangaLexChunks[i]));
        delete window.mangaLexChunks;
        window.mangaLexData=await decompress(new Blob(chunks).stream());
        await window.mlLocalize(window.mangaLexData);
        if(language==="en")await window.mlApplySourceEn(window.mangaLexData,window.mangaLexData.revision18);
        const glossarySources=window.quickGlossary.stop();
        for(const script of scripts) await loadScript(script);
        if(glossarySources) window.restoreGlossarySources(glossarySources);
        // Keep a deliberate navigation choice; hashes still work on the original reader.
        ready=true;
        if(selected) selected.click();
        bar.hidden=true;
      })().catch(showFailure);
    }
    nav.addEventListener('click',e=>{
      const button=e.target.closest('button[data-tab]');
      if(ready||!button)return;
      e.stopImmediatePropagation();
      if(button.dataset.tab==='terms'){
        selected=button;
        return;
      }
      if(location.hash) {
        const url=new URL(location.href);url.hash='';
        history.replaceState(history.state,'',url);
      }
      full(button);
    },true);
    const openHash=()=>{if(location.hash.length>1&&!ready){selected=undefined;full();}};
    window.addEventListener('hashchange',openHash);
    retry.addEventListener('click',()=>location.reload());
    full();
})();

// Daten sidebar
;(()=>{
 const $=s=>document.querySelector(s),nav=$('#section-nav'),bar=$('.ml-tools'),main=$('main.wrap')
 if(!nav||!bar||!main)return
 const tr=(r,e,j)=>({ru:r,en:e,ja:j}[document.documentElement.lang]||r)
 const make=(tag,cls,text)=>{let n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;if(tag==='button')n.type='button';return n}
 const mq=matchMedia('(max-width:780px)')
 const groups=[
 [tr('Справочник','Reference','事典'),'sources','terms','techniques','characters','power'],
 [tr('Источники','Sources','資料'),'databook','novels','keyword_cards','klub_outside'],
 [tr('Исследование','Research','研究'),'contradictions','multipliers','source_research']]
 const paths={
 sources:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
 terms:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 techniques:'M3 3l4 1 13 15m-4 1 5-5M21 3l-4 1-3 4M9 14l-6 7m0-6 5 5',
 characters:'M15 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21a8 7 0 0 1 16 0M18 4q6 4 0 8',
 power:'M2 12h5l3-9 4 18 3-9h5',databook:'M4 4v16M8 4v16m4-16v16m4-15 5 14',
 novels:'M19 3H6q-3 0-3 3v13q0 2 3 2h13V3M3 19q0-2 3-2h13M8 8h7',
 keyword_cards:'M3 3h9l10 10-9 9L3 12ZM8 7v1',
 klub_outside:'M3 4h18v13H9l-6 4ZM7 9h10M7 12h6',
 contradictions:'M12 3 2 20h20ZM12 9v4m0 3v1',multipliers:'M5 5l14 14M19 5 5 19',
 source_research:'M3 4h7v16H3ZM14 4h7v16h-7ZM5 9h3m8 4h3'}
 const icon=d=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+d+'"/></svg>'
 const toggle=make('button','bd-menu','☰ '+tr('Меню','Menu','メニュー')),shade=make('div','bd-shade')
 const brand=make('a','bd-brand','Bleach Daten');brand.href='./index.html'
 bar.prepend(toggle,brand);document.body.append(shade)
 const close=make('button','bd-close','× '+tr('Закрыть','Close','閉じる'))
 const rail=make('div','bd-rail');nav.before(rail);rail.append(close,nav)
 for(const [name,...ids] of groups){
  nav.append(make('div','bd-label',name))
  for(const id of ids){const b=nav.querySelector('[data-tab='+id+']');if(!b)continue;nav.append(b);b.style.setProperty('--glyph','url("data:image/svg+xml,'+encodeURIComponent(icon(paths[id]).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '))+'")')}
 }
 const show=(v,focus=true)=>{
  const on=v&&mq.matches;document.body.classList.toggle('bd-open',on)
  toggle.setAttribute('aria-expanded',String(on));rail.inert=mq.matches&&!on
  for(const n of main.children)if(n!==rail)n.inert=on
  if(on)close.focus({preventScroll:true});else if(focus)toggle.focus({preventScroll:true})
 }
 toggle.setAttribute('aria-controls','section-nav')
 toggle.onclick=()=>show(!document.body.classList.contains('bd-open'))
 shade.onclick=close.onclick=()=>show(false)
 mq.addEventListener('change',()=>show(false,false))
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('bd-open'))show(false)})
 document.addEventListener('click',e=>{if(e.target.closest('#section-nav [data-tab]')){show(false,false);window.scrollTo(0,0)}},true)
 let start=mq.matches&&!location.hash&&!new URLSearchParams(location.search).has('record')
 try{if(sessionStorage.getItem('bd-intro'))start=false;else if(start)sessionStorage.setItem('bd-intro','1')}catch{}
 show(start,false)
 const filters=tr('Фильтры','Filters','絞り込み')
 function enhance(sec){
  if(sec.classList.contains('hidden'))return
  const tab=nav.querySelector('[data-tab="'+sec.id+'"]')
  if(!tab)return
  let h=sec.querySelector('.bd-heading')
  if(!h){h=make('h2','bd-heading');sec.prepend(h)}
  if(h.textContent!==tab.textContent)h.textContent=tab.textContent
  if(sec.id==='source_research'&&sec.querySelector(':scope > #audit_search')){
   const row=make('div','tools');h.after(row);row.append($('#audit_search'))
   const inv=sec.querySelector('.source-inventory')
   if(inv){const info=make('details','bd-info');row.after(info);info.append(make('summary','',tr('Объём базы по источникам','Source coverage','資料の収録状況')),inv)}
  }
  const toolbar=sec.querySelector(':scope > .tools:not([id$="_choices"])')
  const nodes=sec.querySelectorAll(':scope > .source-filters,:scope > .tools > .filter-group,:scope > .tools[id$="_choices"],:scope > #tech-category-buttons,:scope > #research_filters,:scope > .tools > #mult-parameter,:scope > .tools > #mult-certainty,:scope > .tools > label:has(#techcatalogsort)')
  if(!nodes.length)return
  let panel=sec.querySelector('.bd-panel')
  if(!panel){
   panel=make('dialog','bd-panel');panel.setAttribute('aria-label',filters)
   const top=make('div','bd-top'),done=make('button','bd-action',tr('Готово','Done','完了'))
   top.append(make('strong','',filters),done);panel.append(top);sec.append(panel)
   const btn=make('button','bd-action');btn.innerHTML=icon('M3 7h5m4 0h9M3 17h10m4 0h4M8 5h4v4H8ZM13 15h4v4h-4Z')+'<span></span>'
   if(toolbar)toolbar.append(btn);else h.after(btn)
   btn.onclick=()=>panel.showModal();done.onclick=()=>panel.close()
   panel.onclick=e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY>r.bottom||e.clientY<r.top)panel.close()}}
   const update=()=>{
    const active=[...panel.children].slice(1).filter(group=>{
     let all=group.querySelectorAll('[aria-pressed]'),yes=group.querySelectorAll('[aria-pressed=true]')
     if(group.tagName==="SELECT")return group.selectedIndex>0;if(group.id.endsWith("_choices")||group.id==="tech-category-buttons")return yes.length&&yes[0]!==all[0];return all.length&&yes.length!==all.length&&!(group.matches('details')&&yes.length===1&&yes[0]===all[0]&&group.querySelectorAll('button').length===all.length)
    })
    btn.lastChild.textContent=filters+(active.length?' · '+active.length:'')
    btn.title=active.map(n=>n.querySelector('summary,legend')?.textContent||n.id).join(' · ')
   }
   panel.addEventListener('change',update);new MutationObserver(update).observe(panel,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed']})
  }
  for(const n of nodes){
   if(n.matches('fieldset.source-filters')&&n.querySelectorAll('button').length>10){
    const group=make('details','bd-options');group.append(make('summary','',n.querySelector('legend')?.textContent||filters),n);panel.append(group)
   }else panel.append(n)
  }
 }
 const watch=()=>main.querySelectorAll(':scope > section:not(.hidden)').forEach(enhance)
 const observer=new MutationObserver(watch)
 for(const n of main.children)if(n.tagName==='SECTION')observer.observe(n,{attributes:true,attributeFilter:['class'],childList:true})
 new MutationObserver(watch).observe(nav,{subtree:true,childList:true,characterData:true})
 watch();document.documentElement.classList.add('bd')
})()

