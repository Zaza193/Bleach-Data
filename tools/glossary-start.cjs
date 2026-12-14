// Browser template expanded by build-glossary.cjs.
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const n=x=>String(x??'').normalize('NFKC').toLowerCase();
  const fmt=new Intl.NumberFormat('ru');
  const tools=$('terms').querySelector('.tools'),search=$('termq');
  for(const id of ['termvol','cat','scope'])$(id).hidden=true;
  const events=new AbortController(), options={signal:events.signal};
  let filter,frame;
  /*shared*/
  function init(index){
    const labels=new Map(index.sources);
    const terms=index.terms.map(t=>({
      id:t[0],ja:t[1],ru:t[2],reading:t[3],fandom_ru:t[4],description:[t[5]],cat:t[6],
      first_volume:t[8],first_page:t[9],frequency:t[10],names:t[11],text:t[12],sources:t[13],reading_ru:t[14]
    }));
    function render(){
      const query=n(search.value.trim()),sort=$('sort').value,selected=filter.selected;
      const matches=[];
      for(const term of terms){
        if(query&&!term.text.includes(query))continue;
        const names=term.sources.filter(id=>selected.has(id)).map(id=>labels.get(id));
        if(!term.sources.length&&selected.size===labels.size)names.push('Источник уточняется');
        if(names.length)matches.push({term,source:names.join(' · '),rank:!query||term.names.includes(query)?0:term.names.some(name=>name.includes(query))?1:2});
      }
      matches.sort(({term:a,rank:x},{term:b,rank:y})=>x-y||
        (sort==='freq'?b.frequency-a.frequency:sort==='ja'?a.ja.localeCompare(b.ja,'ja'):a.first_volume-b.first_volume||a.first_page-b.first_page));
      $('termcount').textContent='Найдено: '+fmt.format(matches.length)+' из '+fmt.format(terms.length);
      $('termresults').innerHTML=matches.map(m=>termCard(m.term,m.source)).join('')||'<p class="empty">Нет совпадений.</p>';
    }
    filter=filterButtons(labels,new Set(labels.keys()),'Источники',render,{expanded:true});
    filter.choices.id='terms_source_filters';
    tools.after(filter.container);
    mountFacet('sort','Сортировка',true);
    document.addEventListener('click',ev=>{if(!ev.target.closest('.filter-group'))closeFacets()},options);
    document.addEventListener('keydown',ev=>{if(ev.key==='Escape')closeFacets()},options);
    search.addEventListener('input',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(render)},options);
    $('sort').addEventListener('change',render,options);
    render();
  }
  window.quickGlossary={init,stop(){
    events.abort();cancelAnimationFrame(frame);
    filter?.container.remove();
    tools.querySelector('.filter-group')?.remove();
    $('termresults').replaceChildren();
    return filter && [...filter.selected];
  }};
})();
