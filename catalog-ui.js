(() => {
 'use strict';
 const by = id => document.getElementById(id);
 const E = (tag, text) => {const el = document.createElement(tag); if (text != null) el.textContent = text; return el;};
 const q = new URL(location.href).searchParams;
 const landing = !by('query');
 const lang = landing ? 'ru' : q.get('lang') === 'ja' ? 'ja' : 'en';
 const ui = {
  ru: {
   ru: ['Скачать записи базы: японский оригинал + русский текст', 'Только выделенные записи и их источники, TXT.'],
   en: ['Скачать записи базы: японский оригинал + английский текст', 'Только выделенные записи и их источники, TXT.'],
   ja: ['Скачать записи базы: только японский', 'Японский текст выделенных записей и их источников, TXT.'],
   corpus:['Скачать полный японский корпус','Манга, новеллы, датабуки, японские субтитры, KEY WORD и Klub Outside, ZIP. Не только выбранные записи базы.'],
   unavailable:'В этой сборке файл недоступен.', preview:'Рабочая версия, не полная выгрузка.',
  },
  en: {
   en:['Download database entries: Japanese sources + English','Selected records and their sources only, TXT.'],
   unavailable:'This build does not include this file.',
   preview:'Preview only, not the complete export.',
   title:'BLEACH reference database',subtitle:'English entries checked against the Japanese sources. Editorial notes, character judgments and reported outcomes are kept distinct.',
   search:'Search the database',loading:'Loading entries…',empty:'No matching entries.',more:'Show more',count:'Entries',downloads:'Download',
   all:'All sections', facet:'All topics', materials:'All source materials', direct:'Permanent link to entry', related:'Related entries: ', pending:(n,total)=>'Local preview: '+n.toLocaleString('en')+' of '+total.toLocaleString('en')+' entries are translated. Coverage and fidelity checks are ongoing.',
  },
  ja: {
   ja:['選定データをダウンロード：日本語のみ','選定項目と関連する日本語原文（TXT）。'],
   unavailable:'このビルドにはファイルが含まれていません。',
   title:'BLEACH データベース',subtitle:'選定項目と関連する日本語原文を収録しています。',
   search:'データベースを検索',loading:'読み込み中…',empty:'該当する項目がありません。',more:'さらに表示',count:'件',downloads:'ダウンロード',
   all:'すべての分類', facet:'すべての項目', materials:'すべての資料', direct:'項目のリンク', related:'関連項目：',
  }
 };
 const t = ui[lang];
 document.documentElement.lang = lang;
 const get = async p => {
  const r = await fetch(p,{credentials:'same-origin'});
  if(!r.ok) throw Error(r.status);
  return r.json();
 };
 const localURL = value => {
  if(typeof value !== 'string'||!value||/^(?:[a-z]+:|\/|\\)/i.test(value))return null;
  try {
   const u=new URL(value,location.href);
   return u.origin===location.origin && u.pathname.startsWith(new URL('./',location.href).pathname) ? u : null;
  }catch{return null;}
 };
 function fileLink(label, url) {
  const a=E('a',label); a.href=url.href; a.download=''; return a;
 }
 async function downloads(){
  const list=by('export-list');
  let cfg={}; if(list) try{cfg=await get('./data/catalog-downloads.json');}catch{}
  for(const key of list?[lang]:[]){
   const li=E('li'), [label,body]=t[key], u=localURL(cfg[key]);
   li.append(u?fileLink(label+" (.txt.gz)",u):E('strong',label));
   const extra=key==='en'&&cfg.preview ? ' '+t.preview : '';
   const desc=E('span',body+extra+(!u?' '+t.unavailable:''));
   desc.className='file-description';li.append(desc);list.append(li);
  }
  if(!landing)return;
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){by('corpus').remove();return;}
  const place=by('corpus');
  const h=E('h3',t.corpus[0]), p=E('p',t.corpus[1]+' '+t.unavailable);place.append(h,p);
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)) {
   try {
    const m=await get('./data/catalog-local.json'), u=localURL(m.fullJapaneseCorpus);
    if(u)p.replaceChildren(fileLink(t.corpus[0],u),E('span',' · '+t.corpus[1]));
   }catch{}
  }
 }
 downloads();
 if(landing)return;
 document.title=t.title+' · MangaLex';
 by('catalog-title').textContent=t.title;by('catalog-note').textContent=t.subtitle;
 by('search-label').textContent=t.search;by('download-title').textContent=t.downloads;
 by('status').textContent=t.loading;by('more').textContent=t.more;
 const input=by('query'), list=by('results'), form=by('search-form');
 const controls=E('div');controls.className='browse-filters';
 function makeFilter(id,label){const el=E('select');el.id=id;el.setAttribute('aria-label',label);controls.append(el);return el;}
 const filter=makeFilter('category',t.all), topic=makeFilter('topic',t.facet), material=makeFilter('material',t.materials);
 form.append(controls);
 const requested=q.get('entry');if(requested){input.value=requested;document.querySelectorAll('a[hreflang]').forEach(a=>{const u=new URL(a.href);u.searchParams.set('entry',requested);a.href=u.href})}
 const hrefFor=id=>'./catalog.html?'+new URLSearchParams({lang,entry:id}).toString();
 const SOURCES_SEPARATOR=' · ';
 const cache = new Map(), byId = new Map(), originalToId = new Map();
 async function showEvidence(box,x) {
  const url=localURL(x.details); if(!url)return;
  if(box.dataset.loaded)return;
  box.dataset.loaded='1';
  const content=E('div',t.loading);box.append(content);
  try{
   if(!cache.has(url.href))cache.set(url.href,get(url.href));
   const value=(await cache.get(url.href))[x.id];
   if(!value)throw Error('Missing evidence');
   content.replaceChildren();
   if(value.reading)content.append(E('p',(lang==='ja'?'読み：':'Reading: ')+value.reading));
   if(Array.isArray(value.official))for(const item of value.official){
    try{
     const url=new URL(item.url);
     if(url.protocol!=='https:'||url.hostname!=='bleach-anime.com')continue;
     const link=E('a',item.label);link.href=url.href;link.rel='noopener noreferrer';link.target='_blank';
     const p=E('p');p.append(link);content.append(p);
    }catch{}
   }
   if(Array.isArray(value.profiles))for(const profile of value.profiles){
    const header=E('h3',profile.title), fields=E('dl');fields.className='character-facts';
    for(const [label,val] of profile.fields)fields.append(E('dt',label),E('dd',val));
    const ref=E('small',profile.ref);content.append(header,fields,ref);
   }
   const related=[...new Set((value.links||[]).flatMap(id=>byId.has(id)?[id]:(originalToId.get(id)||[])))].filter(id=>id!==x.id);
   if(related.length){
    const p=E('p',t.related);
    related.forEach((id,i)=>{if(i)p.append(E('span',', '));const a=E('a',byId.get(id).title);a.href=hrefFor(id);p.append(a);});
    content.append(p);
   }
   if(!value.evidence.length)content.append(E('p',lang==='ja'?'原文の参照箇所なし':'No located source passage.'));
   for(const e of value.evidence){
    const passage=E('div');passage.className='evidence';
    const loc=e.locator||{}, words=[];
    if(loc.volume!=null)words.push((lang==='ja'?'巻 ':'Vol. ')+loc.volume);
    if(loc.chapter!=null)words.push((lang==='ja'?'話 ':'Ch. ')+loc.chapter);
    if(loc.page!=null)words.push((lang==='ja'?'収録索引の頁 ':'Indexed p. ')+loc.page);
    if(loc.printedPage!=null)words.push((lang==='ja'?'版面頁 ':'Print p. ')+loc.printedPage);
    if(loc.block!=null)words.push((lang==='ja'?'ブロック ':'Block ')+loc.block);
    if(loc.episode)words.push((lang==='ja'?'話 ':'Ep. ')+loc.episode);if(loc.episodes?.length)words.push((lang==='ja'?'話 ':'Ep. ')+loc.episodes.join('–'));
    if(loc.start)words.push(loc.start+(loc.end?' → '+loc.end:''));
    if(loc.parent)words.push((lang==='ja'?'参照元：':'Parent fragment: ')+loc.parent);
    const meta=E('small',[e.source,e.id,...words,loc.track].filter(Boolean).join(' · '));passage.append(meta);
    if(e.ja){const raw=E('blockquote',e.ja);raw.lang='ja';passage.append(raw);}
    content.append(passage);
   }
  }catch{content.textContent=t.unavailable;delete box.dataset.loaded;cache.delete(url.href);}
 }
 const norm=value=>{
  const normalized=String(value??'').normalize('NFKC').toLocaleLowerCase(lang);
  return lang==='en'?normalized.normalize('NFD').replace(/(?<=\p{Script=Latin})\p{Mark}+/gu,'').normalize('NFC'):normalized;
 };
 let rows=[],shown=60;
 function render() {
  const tokens=norm(input.value).trim().split(/\s+/).filter(Boolean);
  const exact=byId.get(input.value.trim());
  const hits=rows.filter(v=>(!filter.value||v.x.kind===filter.value)&&(!topic.value||v.x.topic===topic.value)&&(!material.value||v.sources.includes(material.value))&&(exact?v.x===exact:tokens.every(y=>v.search.includes(y))));
  list.replaceChildren();let frag=document.createDocumentFragment();
  for(const {x} of hits.slice(0,shown)){
   const item=E('article'), h=E('h2'), u=localURL(x.href);
   if(u){const a=E('a',x.title);a.href=u.href;h.append(a);}else h.textContent=x.title;
   item.append(h);
   const m=[x.kind,x.topic,x.source,...(x.facets||[])].filter(Boolean).join(SOURCES_SEPARATOR);
   const meta=E('small',m+(m?SOURCES_SEPARATOR:'')), deep=E('a',x.id);
   deep.href=hrefFor(x.id);deep.setAttribute('aria-label',t.direct+': '+x.id);meta.append(deep);item.append(meta);if(lang==='en'&&x.ja){const raw=E('p',x.ja+(x.reading&&x.reading!==x.ja?' · '+x.reading:''));raw.lang='ja';raw.className='term-original';item.append(raw);}if(x.description)item.append(E('p',x.description));
   if(x.details){const details=E('details');details.append(E('summary',lang==='ja'?'出典と原文':'Japanese evidence and references'));details.addEventListener('toggle',()=>{if(details.open)showEvidence(details,x);});item.append(details);}
   frag.append(item);
  }
  list.append(frag);by('more').hidden=hits.length<=shown;
  by('status').textContent=hits.length ? (lang==='ja'?hits.length+t.count:t.count+': '+hits.length.toLocaleString('en')) : t.empty;
 }
 async function loadCatalog(){
  const target='./data/catalog-'+lang+'.json';
  if(typeof DecompressionStream==='function'&&typeof Response==='function'){
   try{
    const r=await fetch(target+'.gz',{credentials:'same-origin'});
    if(r.ok&&r.body)return await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
   }catch{}
  }
  return get(target);
 }
 loadCatalog().then(data=>{
  if(!Array.isArray(data.items))throw Error('Missing items');
  if(lang==='en'&&data.meta?.preview){
   const el=E('p',t.pending(data.items.length,data.meta.total));el.id='release-notice';
   by('catalog-note').after(el);
  }
  rows=data.items.filter(x=>typeof x?.title==='string'&&x.title.trim()).map(x=>({x,sources:(x.source||'').split(SOURCES_SEPARATOR).filter(Boolean),search:norm([x.id,x.title,x.description,x.ja,x.reading,x.kind,x.topic,x.source,...(x.facets||[])].join(' '))}));
  for(const {x} of rows){byId.set(x.id,x);const key=x.id.slice(x.id.indexOf(':')+1);if(!originalToId.has(key))originalToId.set(key,[]);originalToId.get(key).push(x.id);}
  function fill(el,label,values){
   const old=el.value;el.replaceChildren();
   const options=[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,lang));
   el.add(new Option(label,''));for(const x of options)el.add(new Option(x,x));
   el.value=options.includes(old)?old:'';
  }
  fill(filter,t.all,rows.map(v=>v.x.kind));
  fill(material,t.materials,rows.flatMap(v=>v.sources));
  function refillTopics(){fill(topic,t.facet,rows.filter(v=>!filter.value||v.x.kind===filter.value).map(v=>v.x.topic));}
  refillTopics();
  filter.addEventListener('change',()=>{refillTopics();shown=60;render();});
  for(const [el,evt] of [[input,'input'],[topic,'change'],[material,'change']])el.addEventListener(evt,()=>{shown=60;render();});
  by('more').addEventListener('click',()=>{shown+=60;render();});
  form.addEventListener('submit',e=>e.preventDefault()); render();
 }).catch(()=>{input.disabled=true;filter.disabled=true;topic.disabled=true;material.disabled=true;by('status').textContent=t.unavailable;});
})();
