(() => {
    'use strict';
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
      announce('Не удалось загрузить базу MangaLex.');
      retry.hidden=false;
    }
    function full(target) {
      if(target) selected=target;
      if(pending||ready)return;
      announce('Загружается полная база для выбранного раздела…');
      retry.hidden=true;
      pending=(async()=>{
        window.mangaLexChunks=[];
        await Promise.all(parts.map(loadScript));
        const chunks=parts.map((_,i)=>decodePart(window.mangaLexChunks[i]));
        delete window.mangaLexChunks;
        window.mangaLexData=await decompress(new Blob(chunks).stream());
        await window.mlLocalize(window.mangaLexData);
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
    if(location.hash.length>1||new URLSearchParams(location.search).has('record'))full();
    else {
      (async()=>{
        let index;
        if(window.mlLang!=='ru'){
          await loadScript('data/glossary-'+window.mlLang+'.js?v=16');
          index=await decompress(new Blob([decodePart(window.mlLanguageIndex)]).stream());delete window.mlLanguageIndex;
        }else if(location.protocol==='file:'){
          await loadScript('data/glossary-local.js?v=14');
          index=await decompress(new Blob([decodePart(window.localGlossaryGzip)]).stream());
          delete window.localGlossaryGzip;
        }else{
          const response=await fetch('data/glossary-index-v1.json.gz?v=14');
          if(!response.ok||!response.body)throw Error('Glossary index HTTP '+response.status);
          index=await decompress(response.body);
        }
        if(ready)return;
        if(pending)return;
        window.quickGlossary.init(index);
        bar.hidden=true;
      })().catch(error=>{
        if(!pending&&!ready){
          console.warn('Quick index unavailable; using complete dataset',error);
          full();
        }
      });
    }
})();
