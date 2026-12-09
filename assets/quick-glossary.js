(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=s=>String(s??'').normalize('NFKC').toLowerCase();
  const fmt=new Intl.NumberFormat('ru');
  const batch=48;
  const tool=$('terms').querySelector('.tools');
  const filters=document.createElement('details');
  const summary=document.createElement('summary');
  const search=$('termq');
  const searchControls=['termvol','cat','scope','sort'].map($);
  const source=document.createElement('select');
  const more=document.createElement('button');
  let matches=[],shown=0, frame;
  filters.className='quick-filters';
  summary.textContent='Фильтры и сортировка';
  filters.append(summary,...searchControls);
  source.setAttribute('aria-label','Источник');
  source.add(new Option('Все источники',''));
  filters.append(source);
  tool.append(filters);
  more.id='quick-more';more.type='button';more.textContent='Показать ещё';more.hidden=true;
  $('termresults').after(more);
  const events=new AbortController();
  const style=document.querySelector('.nav');
  const navToggle=$('mobile-nav-toggle');
  const compact=matchMedia('(max-width: 650px)');
  function toggleNav(open) {
    style.classList.toggle('nav-open',open);
    navToggle.setAttribute('aria-expanded',String(open));
  }
  navToggle.addEventListener('click',()=>toggleNav(navToggle.getAttribute('aria-expanded')!=='true'));
  style.addEventListener('click',e=>{if(compact.matches&&e.target.closest('button[data-tab]'))toggleNav(false);});
  function init(index) {
    const {terms,stats,sources}=index;
    const sourceNames=new Map(sources);
    const labels=['страниц','строк','словарных статей','употреблений','спорных моментов'];
    $('stats').innerHTML=stats.map((n,i)=>'<div class="stat"><b>'+fmt.format(n)+'</b><span>'+labels[i]+'</span></div>').join('');
    for(const [id,col] of [['cat',6],['scope',7]])
      for(const value of [...new Set(terms.map(t=>t[col]))].sort()) $(id).add(new Option(value,value));
    for(const [id,label] of sourceNames)source.add(new Option(label,id));
    function paint() {
      const now=matches.slice(shown,shown+batch);
      $('termresults').insertAdjacentHTML('beforeend',now.map(t=>{
        const labels=(source.value?[source.value]:t[13]).map(k=>sourceNames.get(k)).join(' · ')||'Источник уточняется';
        return '<a class="tile catalog-preview" id="'+esc(t[0])+'" href="#term='+encodeURIComponent(t[0])+'">'+
        '<div class="term-ja" lang="ja">'+esc(t[1])+'</div><div class="term-ru">'+esc(t[2])+'</div>'+
        (t[3]?'<div class="reading" lang="ja">'+esc(t[3])+'</div>':'')+(t[4]?'<div class="reading-ru">'+esc(t[4])+'</div>':'')+
        '<div class="preview-description">'+esc(t[5])+'</div><div class="preview-source">'+esc(labels)+'</div></a>';
      }).join(''));
      shown+=now.length;
      more.hidden=shown>=matches.length;
    }
    function render() {
      const q=norm(search.value.trim()), v=$('termvol').value, cat=$('cat').value, scope=$('scope').value, sort=$('sort').value;
      const rank=t=>!q?0:t[11].includes(q)?0:t[11].some(x=>x.includes(q))?1:2;
      matches=terms.filter(t=>(!q||t[12].includes(q))&&(!v||t[14].includes(v))&&(!cat||t[6]===cat)&&(!scope||t[7]===scope)&&(!source.value||t[13].includes(source.value)));
      matches.sort((a,b)=>rank(a)-rank(b)||(sort==='freq'?b[10]-a[10]:sort==='ja'?a[1].localeCompare(b[1],'ja'):a[8]-b[8]||a[9]-b[9]));
      $('termcount').textContent='Найдено: '+fmt.format(matches.length)+' из '+fmt.format(terms.length);
      $('termresults').innerHTML=matches.length?'':'<p class="empty">Нет совпадений.</p>';
      shown=0;paint();
    }
    const queue=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(render);};
    search.addEventListener('input',queue,{signal:events.signal});
    for(const e of [...searchControls,source])e.addEventListener('change',queue,{signal:events.signal});
    more.addEventListener('click',paint,{signal:events.signal});
    render();
  }
  window.quickGlossary={init,stop() {
    cancelAnimationFrame(frame);events.abort();more.remove();
    for(const e of searchControls)tool.append(e);
    for(const id of ['cat','scope']) {
      const select=$(id);
      while(select.options.length>1)select.remove(1);
    }
    filters.remove();
  }};
})();
