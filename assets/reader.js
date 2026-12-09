
const D=window.mangaLexData; delete window.mangaLexData;const $=id=>document.getElementById(id);const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const n=x=>String(x??'').normalize('NFKC').toLowerCase();const lines=D.pages.flatMap(p=>p.lines);const bare=s=>s.replace(/\([^()]*\)|（[^（）]*）/g,'');const refs=new Map;D.terms.forEach(t=>t.contexts.forEach(c=>{if(!refs.has(c.block_id))refs.set(c.block_id,new Set);refs.get(c.block_id).add(t.id)}));const byTerm=new Map(D.terms.map(t=>[t.id,t]));let pg=0;const pkey=(v,p)=>`${v}:${p}`;const pageMap=new Map(D.pages.map((p,i)=>[p.key,i]));const vtags=t=>Object.entries(t.volume_counts).filter(([v,n])=>n).map(([v,n])=>`<span class="chip">т.${v}: ${n}</span>`).join('');const locs=t=>Object.entries(t.pages_by_volume).filter(([v,p])=>p.length).map(([v,p])=>`т.${v}: ${p.join(', ')}`).join(' · ');function tab(id){document.querySelectorAll('main>section').forEach(x=>x.classList.toggle('hidden',x.id!==id));document.querySelectorAll('.nav button').forEach(x=>x.classList.toggle('active',x.dataset.tab===id));}document.querySelectorAll('.nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));$('stats').innerHTML=[[D.meta.page_count,'страниц'],[D.meta.source_lines,'строк'],[D.meta.term_count,'словарных статей'],[D.meta.term_occurrences,'употреблений'],[D.meta.contradiction_count,'спорных моментов']].map(([a,b])=>`<div class="stat"><b>${a}</b><span>${b}</span></div>`).join('');for(const [id,key] of [['cat','cat'],['scope','scope']]){[...new Set(D.terms.map(t=>t[key]))].sort().forEach(x=>$(id).add(new Option(x,x)))}const multiplierByLine=new Map(D.multiplier_review.map(x=>[x.block_id,x]));function multiplierNote(id,ru){const x=multiplierByLine.get(id);return x&&!String(ru).includes("[Примечание о множителе:")?`<p class="muted" style="font-size:13px;border-left:3px solid #aebfc8;padding-left:9px">Множитель: ${e(x.note)}</p>`:"";}const mangaLinesById = new Map(lines.map(line => [line.id,line]));
const mangaPassageByLine = new Map(D.manga_passages.flatMap(passage =>
    passage.refs.map(ref => [ref,passage])));

function mangaPassageFor(line) {
    const id = line.block_id || line.id;
    return mangaPassageByLine.get(id) || {refs:[id],ja:line.ja,ru:line.ru};
}

function uniqueMangaPassages(rows) {
    const seen = new Set();
    return rows.filter(row => {
        const key = mangaPassageFor(row).refs[0];
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

function mangaLineLink(id) {
    const line = mangaLinesById.get(id);
    return `<a href="#${e(id)}" data-page="${pkey(line.volume,line.page)}" data-line="${e(id)}">Том ${line.volume} · стр. ${line.page} · ${e(id)}</a>`;
}

function mangaPassageText(passage) {
    return `<div class="jp" lang="ja">${e(passage.ja)}</div><div class="ru">${e(passage.ru)}</div>`;
}

function context(c) {
    const passage = mangaPassageFor(c);
    const label = {
        power_evidence:"свидетельство из текста",
        technique_evidence:"описание / подтверждение",
        context_normalized:"контекстная формула",
        contextual_ruby:"контекстная фуригана",
    }[c.type] || "совпадение";
    return `<div class="context"><div class="manga-line-refs">${passage.refs.map(mangaLineLink).join(" · ")}</div>
        <span class="muted">${e(label)}</span>${mangaPassageText(passage)}
        ${passage.refs.map(id => multiplierNote(id,passage.ru)).join("")}</div>`;
}

function lineCard(line, page) {
    const passage = mangaPassageFor(line);
    const refsHere = passage.refs.filter(ref => mangaLinesById.get(ref).page === page);
    const termIds = new Set(passage.refs.flatMap(ref => [...(refs.get(ref) || [])]));
    return `<div class="readingline"><div class="sourceid manga-line-refs">${passage.refs.map(ref =>
        refsHere.includes(ref) ? `<span id="${e(ref)}">${e(ref)}</span>` : mangaLineLink(ref)).join(" · ")}
        ${line.ocr_issue ? '<span class="chip ocr">OCR: неразборчиво</span>' : ""}</div>
        ${mangaPassageText(passage)}${passage.refs.map(id => multiplierNote(id,passage.ru)).join("")}
        <div class="termrefs">${[...termIds].map(id => `<button data-term="${e(id)}">${e(byTerm.get(id).ja)}</button>`).join("")}</div></div>`;
}
const detail=$('detail');const byTech=new Map(D.techniques.map(t=>[t.id,t]));function openDetail(html){$('detailBody').innerHTML=html;if(!detail.open)detail.showModal();detail.scrollTop=0;} $('closeDetail').onclick=()=>detail.close();detail.addEventListener('click',ev=>{if(ev.target===detail){const r=detail.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)detail.close()}});
function previewDescription(value) {
    const text = String(value || "").trim();
    const sentence = text.match(/^.*?[.!?](?=\s+\p{Lu}|$)/u)?.[0] || text;
    return sentence.length > 170 ? sentence.slice(0,167).trimEnd() + "…" : sentence;
}
function termCard(t, source) {
    const summary = previewDescription(t.description[0]) || t.cat;
    return `<a class="tile catalog-preview" id="${e(t.id)}" href="#term=${encodeURIComponent(t.id)}" target="_blank" rel="noopener">
        ${t.ja ? `<div class="term-ja" lang="ja">${e(t.ja)}</div>` : ""}<div class="term-ru">${e(t.ru)}</div>
        ${t.reading ? `<div class="reading" lang="ja">${e(t.reading)}</div>` : ""}${readingRu(t)}
        <div class="preview-description">${e(summary)}</div>
        <div class="preview-source" title="${e(source)}">${e(source)}</div>
    </a>`;
}
function readingRu(t){if(!t.reading_ru)return '';const f=t.fandom_ru;const r=t.reading_ru;return `<div class="reading-ru">${e(f||r)}${f&&f!==r?` <span class="reading-alt">· ${e(r)}</span>`:''}</div>`}
function techCard(technique, labels) {
    const first = technique.evidence[0];
    const manga = first ? `Манга · том ${first.volume}, стр. ${first.page}` : `Манга · том ${technique.volume}`;
    const source = labels.map(label => label === "manga" ? manga : label).join(" / ");
    const letter = technique.classification.schrift;
    return `<a class="tile catalog-preview" href="#tech=${encodeURIComponent(technique.id)}" target="_blank" rel="noopener">
        ${technique.ja ? `<div class="term-ja" lang="ja" title="${e(technique.ja)}">${e(technique.ja)}</div>` : ""}
        <div class="term-ru" title="${e(technique.ru)}">${e(technique.ru)}</div>
        ${technique.reading ? `<div class="reading" lang="ja">${e(technique.reading)}</div>` : ""}
        ${letter ? `<div class="preview-status">Шрифт ${e(letter)}</div>` : ""}
        <div class="preview-description">${e(previewDescription(technique.description) || technique.kind)}</div>
        <div class="preview-source" title="${e(source)}">${e(source)}</div>
    </a>`;
}
function allowsFacet(id, values) {
    const select = $(id);
    if (!select.multiple) return !select.value || values.some(value => String(value) === select.value);
    return select.selectedOptions.length === select.options.length ||
        values.some(value => select.facetSelection.has(String(value)));
}
function renderTech(){window.renderTechniqueCatalog?.();}$('techq').oninput=renderTech;$('techkind').onchange=renderTech;$('techvol').onchange=renderTech;function techniqueOverview(id){const t=byTech.get(id);if(!t)return;return `<h2 lang="ja">${e(t.ja||(t.named?t.ru:'Название не указано'))}</h2><div class="meaning">${e(t.ru)}</div><p class="muted">${e(t.reading)} · ${e(t.kind)}</p>${readingRu(t)}<h3>Описание и действие</h3><p>${e(t.description)}</p><div class="termrefs">${t.term_ids.map(id=>`<button data-term="${e(id)}">${e(byTerm.get(id).ja)}</button>`).join('')}</div><div id="tech_manga_evidence"><h3>Манга</h3>${uniqueMangaPassages(t.evidence).map(context).join('')}</div>`}function termOverview(id, explanation){const t=byTerm.get(id);if(!t)return;return `<h2 lang="ja">${e(t.ja)}</h2><div class="meaning">${e(t.ru)}</div><p class="muted">${e(t.reading)}</p>${readingRu(t)}${t.reading_variants?.length?`<p class="muted">Варианты каны: ${e(t.reading_variants.join(" · "))}</p>`:""}<div><span class="chip">${e(t.cat)}</span>${t.scope === "BLEACH" ? "" : `<span class="chip">${e(t.scope)}</span>`}</div>${explanation}${t.aliases.length?`<p class="muted">Варианты: ${e(t.aliases.join(' · '))}</p>`:''}${t.contexts.length ? `<p class="muted">Первое найденное употребление: т.${t.first_volume}, стр. ${t.first_page}</p><details class="term-locations"><summary>Употребления по томам</summary><div class="tags">${vtags(t)}</div><p class="muted">${e(locs(t))}</p></details>${t.technique_ids?.length?`<h3>Связанные техники</h3><div class="termrefs">${t.technique_ids.map(id=>`<button data-tech="${e(id)}">${e(byTech.get(id).ru)}</button>`).join('')}</div>`:''}` : ''}`}
function glossaryMatchRank(term, query) {
    const names = [term.ja, term.reading, term.reading_ru, term.fandom_ru, term.ru, ...term.aliases].map(n);
    if (names.includes(query)) return 0;
    if (names.some(name => name.includes(query))) return 1;
    return 2;
}
function renderTerms(){window.renderGlossary?.();}['termq','cat','scope','sort','termvol'].forEach(id=>$(id).addEventListener(id==='termq'?'input':'change',renderTerms));D.pages.forEach(p=>$('page').add(new Option(`Том ${p.volume} · стр. ${p.page}`,p.key)));const legacyAppendix=v=>v===1?185:v===2?183:v===3?182:v===4?185:v===5?183:v===6?184:v===7?180:v===8?184:v===10?195:v===11?203:v===12?192:v===13?169:v===14?195:v===15?182:v===16?188:v===17?208:v===18?203:v===19?201:v===20?219:v===21?187:v===22?202:v===23?172:v===24?179:v===25?190:v===26?203:v===27?186:v===28?187:v===29?195:v===30?186:v===31?192:v===32?187:v===33?182:v===34?211:v===35?201:v===36?190:v===37?210:v===38?190:v===39?186:184;const chapterList=v=>D.meta.chapters.filter(c=>c.volume===v&&Number.isInteger(c.start_page)&&Number.isInteger(c.end_page));const tailPage=v=>{if(v<=39)return legacyAppendix(v);const cs=chapterList(v);const last=D.pages.filter(p=>p.volume===v).at(-1)?.page||1;return Math.min(last,cs.length?Math.max(...cs.map(c=>c.end_page))+1:2);};for(const v of [...new Set(D.pages.map(p=>p.volume))]){$('chapter').add(new Option(`Том ${v} · Обложка`,pkey(v,1)));chapterList(v).forEach(c=>$('chapter').add(new Option(`Том ${v} · ${c.chapter}. ${c.name}${c.boundaries_inferred?" (границы условны)":""}`,pkey(v,c.start_page))));$('chapter').add(new Option(`Том ${v} · ${v<=39?"Приложения":"Остальные страницы / границы глав не установлены"}`,pkey(v,tailPage(v))));}function reader(p,id){pg=typeof p==='number'?Math.min(D.pages.length-1,Math.max(0,p)):(pageMap.get(p)??0);let r=D.pages[pg];$('page').value=r.key;let c=chapterList(r.volume).find(c=>r.page>=c.start_page&&r.page<=c.end_page);$('chapter').value=pkey(r.volume,c?c.start_page:r.page===1?1:tailPage(r.volume));$('pagecontent').innerHTML=`<article class="panel"><div class="muted">Том ${r.volume} · ${c?e(c.name)+(c.boundaries_inferred?" (границы условны)":""):r.page===1?'Обложка':r.volume<=39?'Приложения':'Без установленной главы'}</div><h2>Страница ${r.page}</h2>${r.lines.length?uniqueMangaPassages(r.lines).map(line=>lineCard(line,r.page)).join(''):'<p class="empty">В исходном файле текст отсутствует.</p>'}</article>`;tab('reader');if(id){const el=$(id)?.closest('.readingline');if(el){el.classList.add('highlight');el.scrollIntoView({block:'center'});}}else window.scrollTo({top:0,behavior:'instant'});}['prev','prev2'].forEach(id=>$(id).onclick=()=>reader(pg-1));['next','next2'].forEach(id=>$(id).onclick=()=>reader(pg+1));$('page').onchange=()=>reader($('page').value);$('chapter').onchange=()=>reader($('chapter').value);$('qalist').innerHTML=D.issues.map(l=>`<div class="panel"><p><b>${e(l.issue)}</b></p>${context({...l,type:'surface'})}</div>`).join('');document.addEventListener('click',ev=>{let b=ev.target.closest('[data-page],[data-term],[data-tech],[data-power]');if(!b)return;ev.preventDefault();if(b.dataset.term)openTerm(b.dataset.term);else if(b.dataset.tech)openTech(b.dataset.tech);else if(b.dataset.power)window.open('#power='+encodeURIComponent(b.dataset.power),'_blank','noopener');else {if(detail.open)detail.close();reader(b.dataset.page,b.dataset.line)}});renderTerms();renderTech();reader(0);tab('terms');
const byPower=new Map(D.power.map(t=>[t.id,t]));
for(const [id,key] of [['powersub','characters'],['powercat','category'],['powertype','evidence_type']]){[...new Set(D.power.flatMap(t=>t[key]))].sort((a,b)=>a.localeCompare(b,'ru')).forEach(v=>$(id).add(new Option(v,v)))}
function powerCard(t){return `<a class="tile catalog-preview power-tile" href="#power=${encodeURIComponent(t.id)}" target="_blank" rel="noopener"><div class="power-sub">${e(t.subjects.join(' · '))}</div><div class="power-ja" lang="ja">${e(bare(t.evidence[0].ja))}</div><div class="preview-description">${e(previewDescription(t.summary))}</div><div class="tags"><span class="chip">${e(t.category)}</span><span class="chip">${e(t.evidence_type)}</span></div><div class="preview-source">Манга</div></a>`}
function renderPower(){let q=n($('powerq').value.trim());let a=D.power.filter(t=>allowsFacet('powersub',t.characters)&&allowsFacet('powervol',[t.volume])&&allowsFacet('powercat',[t.category])&&allowsFacet('powertype',[t.evidence_type])&&(!q||n([t.id,t.summary,...t.subjects,...t.characters,t.speaker,t.category,t.evidence_type,...t.evidence.flatMap(x=>[x.ja,bare(x.ja),x.ru])].join(' ')).includes(q)));$('powercount').textContent=`Найдено: ${a.length} из ${D.power.length}`;$('powerresults').innerHTML=a.map(powerCard).join('')||'<p class="empty">Нет совпадений.</p>'}
function powerOverview(id){let t=byPower.get(id);if(!t)return;return `<h2>${e(t.subjects.join(' · '))}</h2><p class="meaning">${e(t.summary)}</p><span class="chip">${e(t.category)}</span> <span class="chip">${e(t.evidence_type)}</span><p class="muted">Говорящий / источник: ${e(t.speaker)} (по контексту, без сверки со сканами)</p><h3>Оригинал и перевод</h3>${uniqueMangaPassages(t.evidence).map(context).join('')}`}
['powerq','powersub','powercat','powertype','powervol'].forEach(id=>$(id).addEventListener(id==='powerq'?'input':'change',renderPower));renderPower();

const byCon=new Map([...D.contradictions,...D.manga_research].map(c=>[c.id,c]));
for(const [id,key] of [['concat','category']]){[...new Set(D.contradictions.map(c=>c[key]))].sort((a,b)=>a.localeCompare(b,'ru')).forEach(v=>$(id).add(new Option(v,v)))}

function conCard(card, labels) {
    const locations = [card.claim_a[0],card.claim_b[0]].filter(Boolean).map(line => `т. ${line.volume}, стр. ${line.page}`);
    const manga = `Манга · ${[...new Set(locations)].join(" / ") || locs(card)}`;
    const source = labels.map(label => label === "manga" ? manga : label).join(" / ");
    return `<a class="tile catalog-preview" href="#con=${encodeURIComponent(card.id)}" target="_blank" rel="noopener">
        <div class="term-ru" title="${e(card.title)}">${e(card.title)}</div>
        <div class="preview-description">${e(previewDescription(card.analysis))}</div>
        <div class="preview-source" title="${e(source)}">${e(source)}</div>
    </a>`;
}

function renderCon(){window.renderContradictionCatalog?.();}
function contradictionOverview(id){let c=byCon.get(id);if(!c)return;return `<h2>${e(c.title)}</h2><p class="muted">${e(c.subjects.join(' · '))}</p><span class="chip">${e(c.status)}</span><span class="chip">${e(c.category)}</span><p class="meaning">${e(c.analysis)}</p><h3>Утверждение / источник A</h3>${uniqueMangaPassages(c.claim_a).map(context).join('')}<h3>Сопоставление / источник B</h3>${c.claim_b.length?uniqueMangaPassages(c.claim_b).map(context).join(''):'<p>Контрпример в обработанных томах не найден.</p>'}<h3>Возможное объяснение</h3><p>${e(c.possible_explanation)}</p><p class="muted">Уверенность в текстовом сопоставлении: ${e(c.confidence)}. Не означает доказанность противоречия. Сверка со сканами не проводилась.</p>`}
['conq','convol','concat'].forEach(id=>$(id).addEventListener(id==='conq'?'input':'change',renderCon));document.addEventListener('click',ev=>{let b=ev.target.closest('[data-con]');if(!b)return;ev.preventDefault();openCon(b.dataset.con)});renderCon();
$('multresults').innerHTML=D.multiplier_review.map(x=>`<div class="context">${mangaPassageFor(x).refs.map(mangaLineLink).join(" · ")}<span class="chip">${e(x.classification)}</span>${mangaPassageText(mangaPassageFor(x))}<p>${e(x.note)}</p></div>`).join('')+`<p class="muted">Словари: <a href="https://kotobank.jp/word/%E5%80%8D%E3%81%99%E3%82%8B-598919">デジタル大辞泉 / 日本国語大辞典</a>; <a href="https://www.kanjipedia.jp/kotoba/0005590300">漢字ペディア</a>.</p>`;