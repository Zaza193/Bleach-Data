(() => {
    'use strict';
const version="93789ebbbb93cbe",bundles={"en": ["data/evidence-en-0.js", "data/evidence-en-1.js", "data/evidence-en-2.js", "data/evidence-en-3.js"], "ja": ["data/evidence-ja-0.js", "data/evidence-ja-1.js", "data/evidence-ja-2.js", "data/evidence-ja-3.js"]};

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
