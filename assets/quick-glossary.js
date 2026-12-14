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
function filterButtons(options, selected, title, onChange, {expanded = false, single = false, bulk = true} = {}) {
        const container = document.createElement(expanded ? "fieldset" : "details");
        container.className = expanded ? "source-filters" : "filter-group";
        const heading = document.createElement(expanded ? "legend" : "summary");
        const actions = document.createElement("div");
        actions.className = "tools";
        const choices = document.createElement("div");
        choices.className = "tools";
        choices.setAttribute("role","group");
        choices.setAttribute("aria-label",title);
        container.append(heading);
        const panel = expanded ? container : document.createElement("div");
        if (!expanded) {
            panel.className = "filter-panel";
            container.append(panel);
            heading.addEventListener("click", () => {
                if (!container.open) closeFacets(container);
            });
        }
        const makeButton = (text, click) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "smallbtn";
            button.textContent = text;
            button.onclick = click;
            return button;
        };
        const buttons = new Map();
        function update() {
            const labels = [];
            for (const [value,button] of buttons) {
                button.setAttribute("aria-pressed",String(selected.has(value)));
                if (selected.has(value)) labels.push(options.get(value));
            }
            if (expanded) heading.textContent = title;
            else {
                const description = !single && labels.length === options.size ? "все (" + options.size + ")" :
                    labels.length ? labels.slice(0,3).join(", ") + (labels.length > 3 ? " +" + (labels.length - 3) : "") :
                    "ничего не выбрано";
                heading.textContent = title + " · " + description;
                heading.title = title + " · " + (labels.join(", ") || description);
            }
        }
        function setAll(enabled) {
            selected.clear();
            if (enabled) for (const value of options.keys()) selected.add(value);
            update();
            onChange();
        }
        if (!single && bulk) {
            actions.append(makeButton("Отметить все категории",() => setAll(true)),
                makeButton("Снять все отметки",() => setAll(false)));
            panel.append(actions);
        }
        if (!expanded && options.size > 25) {
            const search = document.createElement("input");
            search.type = "search";
            search.className = "facet-search";
            search.placeholder = "Поиск вариантов";
            search.setAttribute("aria-label","Поиск вариантов · " + title);
            search.oninput = () => {
                const query = n(search.value.trim());
                for (const [value,button] of buttons) button.hidden = !n(options.get(value)).includes(query);
            };
            panel.append(search);
        }
        panel.append(choices);
        for (const [value,label] of options) {
            const button = makeButton(label,() => {
                if (single) {
                    selected.clear();
                    selected.add(value);
                    if (!expanded) {
                        container.open = false;
                        heading.focus();
                    }
                } else if (selected.has(value)) selected.delete(value);
                else selected.add(value);
                update();
                onChange();
            });
            button.classList.add("filter-option");
            choices.append(button);
            buttons.set(value,button);
        }
        update();
        return {container, choices, selected, enableAll: () => setAll(true), restore(values) {
            selected.clear();
            for (const id of values) if (options.has(id)) selected.add(id);
            update();
            onChange();
        }};
    }

    function closeFacets(keep) {
        document.querySelectorAll(".filter-group[open]").forEach(facet => {
            if (facet !== keep) facet.open = false;
        });
    }
function mountFacet(id,title,single = false,labels = {}) {
        const select = $(id);
        const options = new Map([...select.options].filter(option => single || option.value)
            .map(option => [option.value,labels[option.value] || option.textContent]));
        if (!single) {
            select.querySelector('option[value=""]').remove();
            select.multiple = true;
        }
        const selected = new Set(single ? [select.value] : options.keys());
        select.facetSelection = selected;
        const filter = filterButtons(options,selected,title,() => {
            for (const option of select.options) option.selected = selected.has(option.value);
            select.dispatchEvent(new Event("change",{bubbles:true}));
        },{single});
        for (const option of select.options) option.selected = selected.has(option.value);
        select.hidden = true;
        select.parentElement.classList.add("filter-toolbar");
        select.after(filter.container);
    }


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
