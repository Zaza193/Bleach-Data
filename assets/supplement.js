
(() => {
    "use strict";
    const data = D.supplement;
    const databooks = new Map([["databook_souls",data.databook],["databook_bootleg",data.bootleg],["databook_masked",data.masked],["databook_unmasked",data.unmasked]]);
    const novels = new Map([["novel_safwy_1",data.safwy],["novel_safwy_2",data.safwy_2],["novel_dtsts",data.dtsts],["novel_wdkaly",data.wdkaly],["novel_hdr",data.hdr],["novel_cfyow1",data.cfyow1],["novel_cfyow2",data.cfyow2],["novel_cfyow3",data.cfyow3],["novel_letters",data.letters]]);
    const books = new Map([...databooks,...novels]);
    const bookFor = row => books.get(data.types[row[1]][0]);
    const isBookPage = row => row?.[4] === "databook_page" || row?.[4] === "novel_page";
    const isBookEntry = row => row?.[4] === "databook_entry" || row?.[4] === "novel_entry";
    const sources = new Map(data.records.map(row => [row[0], row]));
    for (const [alias,id] of Object.entries(data.dtsts?.aliases || {})) sources.set(alias,sources.get(id));
    const manuscript = new Map(lines.map(line => [line.id, line]));
    const searchableManga = uniqueMangaPassages(lines);
    const termIndex = new Map(D.terms.map((term, index) => [term.id, index]));
    const byTermIndex = D.terms.map(() => []);
    for (const row of data.records) {
        for (const index of row[8]) byTermIndex[index].push(row);
    }

    const sourceBatchSize = 100;
    const kuboCategory = "klub_outside_qa";
    const kuboLabel = "Ответы Кубо";
    const sourceCategory = index => data.types[index][0].startsWith("klub_outside_") ? kuboCategory : String(index);
    const sourceOptions = new Map([["manga","Манга"]]);
    for (const [index,[id,label]] of data.types.entries()) {
        const category = sourceCategory(index);
        sourceOptions.set(category, category === kuboCategory ? kuboLabel :
            id === "anime_broadcast_excluded" ? "Непроверенные фрагменты телеэфира" : label);
    }
    const formatted = new Intl.NumberFormat("ru");
    const key = value => String(value ?? "").normalize("NFKC").replace(/\s+/g,"").toLowerCase();
    const states = {
        translated: "Русский перевод · оригинал сверен с дорожкой",
        reviewed_translation: "Русский перевод сверен по сборнику",
        provided_unaudited: "Перевод из сборника · ожидает сверки",
        awaiting_translation: "Русский перевод ожидается",
        dot_subtitle_translation: "Перевод Дота · японский текст и таймкоды сопоставлены",
        audit_excerpt: "Перевод фрагмента для аудита",
        exact_text_translation: "Перевод совпадающей японской реплики",
        subtitle_formula: "Перевод названия или команды",
        databook_page: "Текст и перевод из файла датабука",
        databook_entry: "Фрагмент текста и перевода из датабука",
        novel_page: "Текст и перевод из файла новеллы",
        novel_entry: "Фрагмент текста и перевода из новеллы",
        dot_episode: "Синопсис эпизода",
    };
    const dateTime = ms => {
        const pad = (value, n = 2) => String(value).padStart(n, "0");
        return [Math.floor(ms/3600000), Math.floor(ms/60000)%60, Math.floor(ms/1000)%60].map(x => pad(x)).join(":") + "." + pad(ms%1000,3);
    };
    let rows = [];
    let renderedSources = 0;
    let sourceSearchQuery = "";
    let activeTerm = null;
    const sectionSources = new Map();
    const rankPattern = /(?:副)?隊長(?:格|クラス)?/g;
    const rankTerms = new Map(D.terms.filter(term => /^(?:副)?隊長(?:格|クラス)?$/.test(term.ja)).map(term => [term.ja,term]));

    function searchTerms(query) {
        const search = key(query);
        const rank = rankTerms.get(search) || [...rankTerms.values()].find(term => key(term.ru) === search);
        return {search, rank: rank?.ja};
    }

    function matchQuality(fields, parsed) {
        const values = fields.filter(Boolean).flatMap(value => {
            const text = key(value), withoutReading = key(bare(value));
            return text === withoutReading ? [text] : [text, withoutReading];
        });
        if (parsed.rank) {
            const found = [...new Set(values.flatMap(value => value.match(rankPattern) || []))];
            if (found.includes(parsed.rank)) return {score: 0};
            const related = found.filter(value => value.includes(parsed.rank));
            if (related.length) return {score: 2, related};
        }
        return values.some(value => value.includes(parsed.search)) ? {score: 1} : null;
    }

    function relatedLabels(match) {
        return (match?.related || []).map(rank => '<span class="chip">' +
            e("В составе: " + rank + (rankTerms.has(rank) ? " · " + rankTerms.get(rank).ru : "")) + "</span>").join("");
    }

    function uniqueSources(list) {
        const pairs = new Set();
        return list.filter(row => {
            const id = row[0].split("#")[0];
            if (pairs.has(id)) return false;
            pairs.add(id);
            return true;
        });
    }

    function episodeLabel(row) {
        const [ref,,,,,loc] = row;
        if (!ref.startsWith("AN-")) return "";
        const track = data.tracks[loc[0]];
        const episodes = track.episode_numbers;
        if (!episodes.length) return "Фильм";
        const series = episodes.length === 1 ? "Серия " + episodes[0] :
            "Серии " + episodes.join(" и ") + " (общая дорожка)";
        return [series, track.cour ? "кур " + track.cour : null].filter(Boolean).join(" · ");
    }

    function locate(row) {
        const [ref,,,,,loc] = row;
        if (row[4] === "dot_episode") return "TYBW · серия " + loc[1];
        if (ref.startsWith("KO-")) return [loc[0], loc[1], loc[2] ? "стр. PDF по сборнику " + loc[2] : null,
            "абзац DOCX " + loc[3], "язык оригинала " + loc[4]].filter(Boolean).join(" · ");
        if (ref.startsWith("KW-")) return ["кур " + loc[0], "карточка " + loc[1], "абзац DOCX " + loc[2]].join(" · ");
        if (ref.startsWith("DB-")) return [loc[2], loc[1] ? sourcePosition(row) : "", "блок " + String(loc[0]).padStart(3,"0"),
            loc[5] ? "фрагмент " + loc[5] : null, bookFor(row).source.filename].filter(Boolean).join(" · ");
        if (row[4].startsWith("novel_")) {
            const book = bookFor(row);
            const files = book.original_source ? [row[2] ? book.original_source.filename : "",row[3] ? book.source.filename : ""]
                : [book.source.filename];
            return [loc[2],sourcePosition(row),...files].filter(Boolean).join(" · ");
        }
        const [index, start, end, number, role, basis] = loc;
        const track = data.tracks[index];
        return [track.id,
            track.variant || (track.preferred_track ? "основная дорожка" : "вариант не указан"),
            dateTime(start) + "–" + dateTime(end), track.source_archive, track.source_member,
            number ? "запись " + number : null, role, basis].filter(Boolean).join(" · ");
    }

    function sourcePosition(row) {
        if(row[0].match(/^NV-(WDKALY|HDR|CFYOW1|CFYOW2|CFYOW3|LF)-/))return "Стр. "+[row[5][0],row[5][7]].filter(Boolean).join("–")+(row[5][5]?" · фрагмент "+row[5][5]:"");
        if (row[4] === "dot_episode") return "Серия " + row[5][1];
        if (row[0].startsWith("NV-DTSTS-")) return "PDF · стр. " + [row[5][0],row[5][7]].filter(Boolean).join("–");
        if (row[4].startsWith("novel_")) return "Том " + bookFor(row).volume + " · стр. " +
            [row[5][0],row[5][7]].filter(Boolean).join(" → ");
        if (row[0].startsWith("DB-")) return row[5][1] ? "Печатная стр. " + row[5][1] : "Блок " + String(row[5][0]).padStart(3,"0");
        return row[0].startsWith("KW-") ? "Кур " + row[5][0] + " · карточка " + row[5][1] : episodeLabel(row);
    }

    function quote(row, showTitle = true, link = false) {
        const [ref, type, ja, ru, status,, title] = row;
        const episode = episodeLabel(row);
        const origin = data.subtitle_translation_origins[ref];
        const subtitleImport = status === "dot_subtitle_translation" ? data.tracks[row[5][0]].translation_import : null;
        const book = bookFor(row);
        const bookNotes = book ? row[5][3].map(message => '<p class="muted">' + e(message) + '</p>').join("") : "";
        const translationNote = book?.translation_notes?.[ref];
        const editorialPage = status === "novel_page" && book?.russian_editorial_blocks?.includes(row[5][0]);
        const editionText = book === data.dtsts ? (ru ? book.title + " · PDF и " + book.translation_source.filename : "") : book?.original_source ? (editorialPage ? "Примечание в русском файле" :
            ja && ru ? (row[5][8] === "page" ? "Оригинал и перевод сопоставлены по странице" :
                row[5][8] === "reviewed" ? "Японский фрагмент сверен с переводом" : "Японский текст и русский перевод") :
                ja ? "Японский текст. Перевод доступен на странице источника." :
                    "Русский фрагмент. Японский текст доступен на странице источника.") : "";
        const translationLabel = editionText || (book?.text_language === "ru" ? "Русский текст из файла новеллы" :
            translationNote && status === "databook_entry" ? "Перевод с редакторским уточнением" :
            [states[status], origin, subtitleImport?.archive, subtitleImport?.member].filter(Boolean).join(" · "));
        const clarification = translationNote ? '<p class="notice">' + e(translationNote.text) +
            ' <a href="' + e(translationNote.reference) + '" target="_blank" rel="noopener">Словарная статья 倍する</a></p>' : "";
        const citation = link ? sourceLink(ref,ref) : e(ref);
        return '<div class="context' + (book ? " book-context" : "") + '">' +
            (showTitle && title ? '<h4 class="source-title">' + e(title) + '</h4>' : '') +
            '<div class="sourceid">' + citation + '</div><span class="chip">' + e(data.types[type][1]) +
            '</span>' + (episode ? '<span class="chip">' + e(episode) + '</span>' : '') +
            '<p class="muted">' + e(locate(row)) + '</p>' + bookNotes +
            (ja ? '<div class="jp" lang="ja">' + e(ja) + '</div>' : '') +
            clarification + (book === data.dtsts && !ru ? '<p class="muted">' + e(row[6]) + '</p>' : ru || !ja || !book?.original_source ? '<div class="ru">' + e(ru ||
                (book?.original_source || book?.text_language === "ru" ? "В файлах нет текста для этой страницы." : ru ?? states[status])) + '</div>' : "") +
            (ru || ja && editionText ? '<p class="muted">' + e(translationLabel) + '</p>' : '') + '</div>';
    }

    function tiles(list, query, compact = false) {
        const parsed = searchTerms(query);
        return list.map(row => {
            const [ref, type, ja, ru, status,, title] = row;
            const position = sourcePosition(row);
            if (compact) return '<a class="tile catalog-preview" data-source-ref="' + e(ref) + '"' +
                entryAttributes("source",ref) + '><div class="term-ru">' + e(title || ref) +
                '</div><div class="preview-description">' + e(previewDescription(ru || ja)) +
                '</div><div class="preview-source">' + e([data.types[type][1],position].filter(Boolean).join(" · ")) + '</div></a>';
            return '<a class="tile power-tile" data-source-ref="' + e(ref) + '"' + entryAttributes("source",ref) + '>' +
                '<div class="power-sub">' + e(ref) + '</div>' +
                (title ? '<div class="term-ru">' + e(title) + '</div>' : '') +
                '<div class="power-ja jp" lang="ja">' + e(ja) + '</div>' +
                (ru ? '<div class="power-summary">' + e(ru.length > 200 ? ru.slice(0,200) + "…" : ru) + '</div>' : '') +
                '<div class="tags">' + (position ? '<span class="chip">' + e(position) + '</span>' : '') +
                '<span class="chip">' + e(data.types[type][1]) + '</span><span class="chip">' +
                e(states[status]) + '</span>' +
                (parsed.rank ? relatedLabels(matchQuality([ja,ru,title],parsed)) : '') + '</div></a>';
        }).join("");
    }

    const bookPassages = new Map();
    for (const row of data.records) {
        if (!isBookEntry(row) || !row[5][4] || ["review","partial","original"].includes(row[5][6])) continue;
        const parent = row[5][4];
        if (!bookPassages.has(parent)) bookPassages.set(parent,[]);
        bookPassages.get(parent).push(row);
    }

    function sourceOverview(ref, rawPage = false) {
        const row = sources.get(ref);
        const book = bookFor(row);
        if (isBookPage(row) && book!==data.cfyow1 && book?.original_source && row[5][8] === "page") {
            return '<h2>' + e(row[6]) + '</h2><article class="panel">' + quote(row,false) + '</article>';
        }
        const continuation = bookFor(row)?.continuations?.[ref];
        const passages = bookPassages.get(ref);
        if (!rawPage && (passages?.length || continuation)) {
            return '<h2>' + e(row[6]) + '</h2><p class="muted">' +
                e(bookFor(row).title + " · " + sourcePosition(row)) + '</p>' +
                (continuation && (book === data.dtsts || [data.wdkaly,data.hdr,data.cfyow1,data.cfyow2,data.cfyow3,data.letters].includes(book)) ? '<article class="panel">' + quote(sources.get(continuation),true,true) + '</article>' :
                    continuation ? '<p>' + sourceLink(continuation,"Начало фразы на предыдущей странице") + '</p>' : "") +
                (passages || []).map(passage => '<article class="panel">' +
                    quote(passage,passage[5][2] !== "Фрагмент страницы",true) + '</article>').join("") +
                '<p><a class="smallbtn"' + entryAttributes("raw-book-page",ref) + '>Полный текст страницы</a></p>';
        }
        const pair = sources.get(row[7]);
        const evidence = pair ? (ref.endsWith("#question") ? [row,pair] : [pair,row]) : [row];
        const indices = [...new Set(evidence.flatMap(value => value[8]))];
        const index = ref.startsWith("AN-") ? data.records.indexOf(row) : -1;
        const neighbors = index < 0 ? [] : data.records.slice(Math.max(0,index-2),index+3)
            .filter(other => other !== row && other[0].startsWith("AN-") && other[5][0] === row[5][0]);
        const parentLink = isBookEntry(row) && row[5][4] ?
            '<p>' + sourceLink(row[5][4],row[4] === "novel_entry" ? "Открыть страницу новеллы" : "Открыть страницу датабука") +
            (row[5][7] ? ' ' + sourceLink(ref.replace(/-\d{3}-.+$/, "-" + String(row[5][7]).padStart(3,"0")),
                "Открыть страницу " + row[5][7]) : "") + '</p>' : "";
        return '<h2>' + e(row[6] || (pair ? ref.split("#")[0] : ref)) + '</h2>' +
            evidence.map(item => quote(item,false)).join("") +
            parentLink +
            (neighbors.length ? '<details><summary>Соседние записи той же дорожки</summary>' +
                neighbors.map(item => quote(item,false)).join("") + '</details>' : "") +
            (indices.length ? '<h3>Термины словаря</h3><div class="termrefs">' +
            indices.map(index => {
                const term = D.terms[index];
                return '<button type="button" data-term="' + e(term.id) + '">' + e(term.ja + " · " + term.ru) + '</button>';
            }).join("") + '</div>' : "");
    }

    function entryAttributes(kind,id) {
        return ' href="#' + kind + '=' + encodeURIComponent(id) + '" target="_blank" rel="noopener"';
    }

    function sourceLink(ref,label) {
        return '<a class="smallbtn" data-source-ref="' + e(ref) + '"' + entryAttributes("source",ref) + '>' + e(label) + '</a>';
    }

    function entryAddress(kind,id) {
        const url = new URL(location.href);
        url.hash = kind + "=" + encodeURIComponent(id);
        return url.href;
    }

    function match(query, categories, indexed = false) {
        const parsed = searchTerms(query);
        const pool = indexed ?
            [...new Set(Object.values(Object.hasOwn(data.unified,query) ? data.unified[query] : {}).flat())].map(ref => sources.get(ref)) :
            data.records;
        const eligible = pool.filter(row => categories.has(sourceCategory(row[1])));
        if (indexed || !parsed.search) return uniqueSources(eligible);
        const matches = eligible.flatMap(row => {
            const quality = matchQuality([row[0],row[2],row[3],row[6]], parsed);
            return quality ? [{row,score:quality.score}] : [];
        });
        matches.sort((a,b) => a.score - b.score);
        return uniqueSources(matches.map(result => result.row));
    }

    const sourceResultsEnd = $("source_results_end");
    const sourceObserver = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) appendSourceResults();
    }, {rootMargin:"400px"});

    function appendSourceResults() {
        sourceObserver.unobserve(sourceResultsEnd);
        const end = Math.min(renderedSources + sourceBatchSize, rows.length);
        $("source_results").insertAdjacentHTML("beforeend",rows.slice(renderedSources,end)
            .map(result => sourceResultTile(result,sourceSearchQuery)).join(""));
        renderedSources = end;
        sourceResultsEnd.classList.toggle("hidden",end >= rows.length);
        if (end < rows.length) sourceObserver.observe(sourceResultsEnd);
    }

    function sourceResultTile(result,query) {
        if (result.kind === "source") return tiles([result.row],query);
        const line = result.row;
        const passage = mangaPassageFor(line);
        return '<a class="tile power-tile" href="#' + e(line.id) + '" data-page="' + pkey(line.volume,line.page) +
            '" data-line="' + e(line.id) + '"><div class="power-sub">' + e(passage.refs.join(" · ")) +
            '</div><div class="power-ja jp" lang="ja">' + e(passage.ja) + '</div><div class="power-summary">' +
            e(passage.ru) + '</div><div class="tags"><span class="chip">Манга · том ' + e(line.volume) +
            ' · стр. ' + e(line.page) + '</span>' + relatedLabels(result.quality) + '</div></a>';
    }

    function collectSourceResults(query,categories,indexed = false,display = "all") {
        const parsed = searchTerms(query);
        let rows = [];
        if (categories.size > Number(categories.has("manga"))) {
            rows = match(query,categories,indexed)
                .filter(row => display === "all" || (display === "provided" ? row[4] === "provided_unaudited" :
                            row[4] === "reviewed_translation" || isBookPage(row) || isBookEntry(row) ||
                            (row[0].startsWith("AN-") && Boolean(row[3]))))
                .map(row => ({kind:"source",row,quality:query ? matchQuality([row[0],row[2],row[3],row[6]],parsed) : null}));
        }
        if (categories.has("manga")) {
            if (indexed) {
                const refs = new Set(D.terms.filter(term =>
                    [term.ja,term.ru,...term.aliases].some(value => key(value) === parsed.search))
                    .flatMap(term => term.contexts.map(context => context.block_id)));
                for (const row of uniqueMangaPassages([...refs].map(ref => manuscript.get(ref)))) {
                    rows.push({kind:"manga",row,quality:{score:0}});
                }
            } else {
                for (const row of searchableManga) {
                    const passage = mangaPassageFor(row);
                    const quality = query ? matchQuality([...passage.refs,passage.ja,passage.ru],parsed) : null;
                    const target = passage.refs.includes(parsed.search) ? manuscript.get(parsed.search) : row;
                    if (!query || quality) rows.push({kind:"manga",row:target,quality});
                }
            }
        }
        if (query) rows.sort((a,b) => (a.quality?.score ?? 1) - (b.quality?.score ?? 1) ||
            Number(a.row[4] === "awaiting_translation") - Number(b.row[4] === "awaiting_translation"));
        return rows;
    }

    function searchSources() {
        const query = $("source_query").value.trim();
        sourceSearchQuery = query;
        const categories = sectionSources.get("sources").selected;
        const indexed = $("source_method").value === "index";
        const selection = $("source_version").value;
        rows = collectSourceResults(query,categories,indexed,selection === "auto" ? (query ? "all" : "reviewed") : selection);
        $("source_count").textContent = rows.length ? "Записей: " + formatted.format(rows.length) : "Нет совпадений.";
        $("source_results").replaceChildren();
        document.getElementById("audit_results")?.remove();
        if(query && selection==="auto"){
            const block=document.createElement("div");block.id="audit_results";
            const parsed=searchTerms(query);
            block.innerHTML=auditGroup(auditItems.filter(a=>noteFromSources(a,categories)&&matchQuality([a.id,a.analysis,a.title,a.v2.speaker,a.v2.origin],parsed)));
            block.innerHTML+=auditGroup(knotItems.filter(a=>noteFromSources(a,categories)&&matchQuality([a.id,a.analysis,a.title],parsed)),"Разбор новелл");
            $("source_results").after(block);
        }
        renderedSources = 0;
        appendSourceResults();
    }

    window.openTerm = id => window.open(entryAddress("term",id), "_blank", "noopener");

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
    document.addEventListener("click", event => {
        if (!event.target.closest(".filter-group")) closeFacets();
    });
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        const facet = document.querySelector(".filter-group[open]");
        if (!facet) return;
        closeFacets();
        facet.querySelector("summary").focus();
    });

    function mountSources(section, anchor, update, {options = sourceOptions, label, bulk = true} = {}) {
        const id = section === "term_page" ? "term_source" : section + "_source_filters";
        const title = label || (section === "term_page" ? "Источники контекстов" : "Источники");
        const filter = filterButtons(options,new Set(options.keys()),title,update,{expanded:true,bulk});
        filter.choices.id = id;
        anchor.after(filter.container);
        sectionSources.set(section,filter);
        return filter;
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

    function termExplanation(term) {
        const edit = data.glossary_editorial[term.id];
        const paragraphs = edit?.paragraphs || term.description;
        const content = paragraphs.filter(Boolean).flatMap(paragraph => paragraph.split(/\r?\n\s*\r?\n/)).map(paragraph => {
            const location = paragraph.match(/^(Тома?\s+\d+[^:]*|Дополнительная глава \(75\)):\s*(.+)$/s);
            if (!location) return '<p>' + e(paragraph) + '</p>';
            const [,label,text] = location;
            const body = text.charAt(0).toUpperCase() + text.slice(1);
            return '<p><strong>' + e(label) + '.</strong> ' + e(body) + '</p>';
        });
        return '<div class="term-explanation">' + content.join("") + '</div>';
    }

    const kanjiIn = text => new Set(text.match(/\p{Script=Han}/gu) || []);
    const termsByKanji = new Map();
    for (const term of [...D.terms].sort((a,b) => [...a.ja].length - [...b.ja].length)) {
        for (const kanji of kanjiIn(term.ja)) {
            if (!termsByKanji.has(kanji)) termsByKanji.set(kanji,[]);
            termsByKanji.get(kanji).push(term);
        }
    }

    function termLinks(terms) {
        return '<div class="termrefs">' + terms.map(term =>
            '<button type="button" data-term="' + e(term.id) + '"><span lang="ja">' +
            e(term.ja) + '</span> · ' + e(data.glossary_editorial[term.id]?.link_label || term.ru) + '</button>').join("") + '</div>';
    }

    function termRelations(term) {
        const direct = new Set(term.related_ids || []);
        const related = direct.size ? '<h3>Связанные термины</h3>' + termLinks([...direct].map(id => byTerm.get(id))) : "";
        const groups = [];
        for (const kanji of kanjiIn(term.ja)) {
            const entries = termsByKanji.get(kanji);
            const matches = entries.filter(entry => entry.id !== term.id && !direct.has(entry.id));
            if (!matches.length) continue;
            const meanings = [...new Set(entries.filter(entry => entry.ja === kanji).map(entry => entry.ru))];
            const heading = '<h4><span lang="ja">' + e(kanji) + '</span>' +
                (meanings.length ? ' · ' + e(meanings.join(' / ')) : '') + '</h4>';
            const previewSize = 12;
            const rest = matches.slice(previewSize);
            groups.push('<section class="kanji-relations">' + heading + termLinks(matches.slice(0,previewSize)) +
                (rest.length ? '<details><summary>Ещё терминов с ' + e(kanji) + ' · ' + formatted.format(rest.length) +
                    '</summary>' + termLinks(rest) + '</details>' : '') + '</section>');
        }
        return related + (groups.length ? '<h3>Термины с общими кандзи</h3>' + groups.join("") : "");
    }

    function renderTermContexts() {
        if (!activeTerm) return;
        const activeTermSources = sectionSources.get("term_page").selected;
        const candidates = byTermIndex[termIndex.get(activeTerm.id)].filter(row =>
            activeTermSources.has(sourceCategory(row[1])));
        const origins = uniqueSources(candidates);
        const manga = activeTermSources.has("manga") ? uniqueMangaPassages(activeTerm.contexts) : [];
        const combined = [
            ...manga.map(item => ({kind:"manga",item})),
            ...origins.map(item => ({kind:"source",item})),
        ];
        const sceneNotes = (data.anime_glossary.term_notes[activeTerm.id] || [])
            .map(id => notes.get(id)).filter(note => noteFromSources(note,activeTermSources));
        $("term_context_count").textContent = combined.length ?
            "Контекстов: " + formatted.format(combined.length) :
            sceneNotes.length ? "" : activeTermSources.size ? "Контекстов нет." : "Все источники выключены.";
        $("term_contexts").innerHTML = (sceneNotes.length ? '<h3>Разобранные сцены аниме</h3><div class="catalog">' +
            noteTiles(sceneNotes) + '</div>' : "") + combined.map(result => {
            const item = result.item;
            const pair = sources.get(item[7]);
            const content = result.kind === "manga" ? '<span class="chip">Манга</span>' + context(item) :
                pair ? (item[0].endsWith("#question") ? [item,pair] : [pair,item]).map((row,index) => quote(row,index === 0,true)).join("") :
                quote(item,item[4] !== "databook_entry" || item[5][2] !== "Фрагмент страницы",true);
            return '<article class="panel">' + content + '</article>';
        }).join("");
        $("term_contexts").insertAdjacentHTML("beforeend",auditLinks(activeTerm.id,activeTermSources));
    }

    function showTermPage() {
        const id = new URLSearchParams(location.hash.slice(1)).get("term");
        const term = byTerm.get(id);
        if (!term) {
            document.title = "MangaLex · BLEACH / 01–75";
            if (activeTerm && !$("term_page").classList.contains("hidden")) tab("terms");
            activeTerm = null;
            return;
        }
        activeTerm = term;
        document.title = term.ja + " · " + term.ru + " | MangaLex";
        $("term_overview").innerHTML = termOverview(id,termExplanation(term)) + termRelations(term);
        if (detail.open) detail.close();
        tab("term_page");
        sectionSources.get("term_page").enableAll();
    }
    mountSources("term_page",$("term_overview"),renderTermContexts);
    window.addEventListener("hashchange", showTermPage);

    function setupCollection(id, prefix, label, fullPages = false) {
        const section = $(id);
        section.innerHTML = '<div class="tools"><input type="search" aria-label="Поиск ' + e(label) +
            '" placeholder="Поиск по тексту или ID"></div><p class="muted" aria-live="polite"></p>' +
            '<div class="catalog"></div>';
        const input = section.querySelector("input");
        input.placeholder = "Поиск " + label + " · текст или ID";
        const count = section.querySelector("p");
        const results = section.querySelector(".catalog");
        const editions = id === "novels" ? novels : databooks;
        const sourceRows = data.records.filter(row => row[0].startsWith(prefix) &&
            (!fullPages || editions.has(data.types[row[1]][0])));
        const collection = fullPages ? sourceRows.filter(row=>isBookPage(row)&&(![data.wdkaly,data.hdr,data.cfyow1,data.cfyow2,data.cfyow3,data.letters].includes(bookFor(row))||row[2]||row[3])) : sourceRows;
        const entriesByKey = fullPages ? new Map(sourceRows.map(row => [key(row[0]),row])) : null;
        const novelPassages = id === "novels" ? sourceRows.filter(row => isBookEntry(row) && row[5][6] !== "partial") : [];
        const seasons = id === "keyword_cards";
        const scopeOf = row => seasons ? String(row[5][0]) : data.types[row[1]][0];
        let editionFilter;
        const renderCollection = () => {
            const query = searchTerms(input.value.trim());
            const selected = editionFilter?.selected;
            const exactBookEntry = entriesByKey?.get(query.search) ||
                (id === "novels" && sources.get(data.dtsts.aliases?.[input.value.trim().toUpperCase()]));
            const candidates = exactBookEntry ? [exactBookEntry] :
                query.search && novelPassages.length ? novelPassages : collection;
            const hits = uniqueSources(candidates.filter(row =>
                (!selected || selected.has("*") || selected.has(scopeOf(row))) &&
                (!query.search || exactBookEntry || matchQuality([row[0],row[2],row[3],row[6],
                    fullPages ? row[5][2] : null,fullPages ? sourcePosition(row) : null,
                    fullPages ? bookFor(row).title : null], query))));
            count.textContent = hits.length ?
                "Карточек на странице: " + formatted.format(hits.length) :
                "Нет совпадений.";
            results.innerHTML = fullPages ? hits.map(row => {
                const title = e(row[6]);
                const topic = (row[4] === "novel_entry" || [data.wdkaly,data.hdr,data.cfyow1,data.cfyow2,data.cfyow3,data.letters].includes(bookFor(row))) && row[5][6] !== "review" ?
                    (row[3] || row[2]).trim().slice(0,170) : row[6];
                return '<a class="tile catalog-preview" data-source-ref="' + e(row[0]) +
                    '"' + entryAttributes("source",row[0]) + '><div class="term-ru" title="' + title + '">' +
                    e(topic) + '</div><div class="preview-source">' +
                    e([bookFor(row).title,row[5][2],sourcePosition(row)].join(" · ")) + '</div></a>';
            }).join("") : tiles(hits,input.value.trim(),true);
        };
        const editionLabels = {databook_souls:"SOULs.",databook_bootleg:"BOOTLEG",databook_masked:"MASKED",databook_unmasked:"UNMASKED",novel_safwy_1:"SAFWY · том 1",novel_safwy_2:"SAFWY · том 2"};
        editionLabels.novel_dtsts = data.dtsts.title;
        if (fullPages || seasons) {
            const options = new Map([["*",seasons ? "Все сезоны" : id === "novels" ? "Все новеллы" : "Все датабуки"]]);
            for (const row of collection) {
                const edition = scopeOf(row);
                options.set(edition,seasons ? "Сезон " + edition : editionLabels[edition] || editions.get(edition).title);
            }
            editionFilter = filterButtons(options,new Set(["*"]),seasons ? "Сезон TYBW" : id === "novels" ? "Новелла" : "Датабук",
                renderCollection,{expanded:true,single:true,bulk:false});
            editionFilter.choices.id = id + "_choices";
            editionFilter.choices.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin:10px 0";
            input.parentElement.after(editionFilter.choices);
        }
        input.oninput = renderCollection;
        renderCollection();
    }
    setupCollection("klub_outside","KO-","по вопросам и ответам Кубо");
    setupCollection("keyword_cards","KW-","по карточкам KEY WORD");
    setupCollection("databook","DB-","по датабукам",true);
    setupCollection("novels","NV-","по новеллам",true);

    const characters = new Map(D.characters.map(character => [character.id,character]));
    const characterQuery = $("character_query");
    const axes = D.character_stat_axes;
    const characterFacts = {
        birthday:"День рождения",height:"Рост",weight:"Вес",blood_group:"Группа крови",
        zanpakuto:"Занпакто",bankai:"Банкай",hobby:"Хобби",special_skill:"Особый навык",rank:"Ранг",
    };
    const characterLink = character => "#character=" + encodeURIComponent(character.id);
    const factions = new Map(Object.entries(D.character_factions));
    const factionLabel = affiliation => factions.get(affiliation.id) + (affiliation.former ? " (ранее)" : "");
    const characterReference = ref => {
        const row = sources.get(ref);
        return sourceLink(ref,bookFor(row).title + " · " + sourcePosition(row));
    };

    function renderCharacters() {
        const query = key(characterQuery.value);
        const selected = characterFilters.selected;
        const matches = D.characters.filter(character => character.factions.some(affiliation => selected.has(affiliation.id)) &&
            (!query || [character.name,character.ja,...character.aliases].some(value => key(value).includes(query))));
        $("character_count").textContent = "Найдено персонажей: " + formatted.format(matches.length);
        $("character_results").innerHTML = matches.map(character => '<a class="tile catalog-preview" href="' +
            e(characterLink(character)) + '" target="_blank" rel="noopener">' + '<div class="term-ja" lang="ja">' +
            e(character.ja) + '</div><div class="term-ru">' + e(character.name) +
            '</div><div class="preview-description">' + e(character.factions.map(factionLabel).join(" · ")) +
            '</div><div class="preview-source">' +
            e([...new Set(character.profiles.map(profile => books.get(profile.source).title))].join(" · ")) + '</div></a>').join("") ||
            '<p class="empty">Нет совпадений.</p>';
        const combatants = matches.flatMap(character =>
            character.profiles.filter(profile => profile.combat_stats).map(profile => ({character,profile})));
        $("character_stats").hidden = !combatants.length;
        $("character_stats").innerHTML = combatants.length ? '<summary>Боевые показатели BOOTLEG · ' +
            formatted.format(combatants.length) + ' персонажей</summary>' +
            '<p class="muted">Шкалы датабука. Кидо и реацу сведены в один показатель.</p>' +
            '<div class="character-table-wrap"><table class="character-table"><thead><tr><th scope="col">Персонаж</th>' +
            axes.map(axis => '<th scope="col" title="' + e(axis.ja) + '">' + e(axis.ru) + '</th>').join("") +
            '</tr></thead><tbody>' + combatants.map(({character,profile}) => '<tr><th scope="row"><a href="' +
                e(characterLink(character)) + '" target="_blank" rel="noopener">' + e(character.name) + '</a></th>' +
                axes.map(axis => '<td>' + e(profile.combat_stats[axis.key]) + '</td>').join("") + '</tr>').join("") +
            '</tbody></table></div>' : "";
    }

    const characterFilters = filterButtons(factions,new Set(factions.keys()),"Фракции",renderCharacters,{expanded:true});
    characterQuery.parentElement.after(characterFilters.container);
    characterQuery.addEventListener("input",renderCharacters);
    renderCharacters();

    function characterDetails(character) {
        const groups = new Map();
        for (const profile of character.profiles) {
            const entries = Object.entries(profile.personal_data);
            if (!entries.length) continue;
            const variant = profile.variant || "";
            if (!groups.has(variant)) groups.set(variant,new Map());
            const fields = groups.get(variant);
            for (const [field,value] of entries) {
                if (!fields.has(field)) fields.set(field,new Map());
                const values = fields.get(field);
                if (!values.has(value)) values.set(value,new Set());
                values.get(value).add(profile.bio_ref);
            }
        }
        const facts = [...groups].map(([variant,fields]) => '<article class="panel character-profile"><h3>' +
            e(variant || "Анкетные данные") + '</h3><dl class="character-facts">' +
            [...fields].map(([field,values]) => '<dt>' + e(characterFacts[field]) + '</dt><dd>' +
                [...values].map(([value,refs]) => '<div>' + e(value) + ' <span class="termrefs">' +
                    [...refs].map(characterReference).join("") + '</span></div>').join("") + '</dd>').join("") +
            '</dl></article>').join("");
        const scores = character.profiles.filter(profile => profile.combat_stats).map(profile =>
            '<article class="panel character-profile"><h3>Боевые показатели BOOTLEG</h3>' +
            '<p class="muted">Кидо и реацу сведены в одну шкалу.</p><dl class="character-facts">' +
            axes.map(axis => '<dt title="' + e(axis.ja) + '">' + e(axis.ru) + '</dt><dd>' +
                e(profile.combat_stats[axis.key]) + '</dd>').join("") + '</dl>' +
            characterReference(profile.stats_ref) + '</article>').join("");
        const excerpts = new Map(character.profiles.flatMap(profile => profile.descriptions)
            .map(line => [line.ref + "\n" + line.text,line]));
        const descriptions = [...excerpts.values()].map(({ref,text}) => '<article class="panel character-profile">' +
            '<span class="chip">' + e(bookFor(sources.get(ref)).title) + '</span>' +
            '<div class="ru">' + e(text) + '</div>' + characterReference(ref) + '</article>').join("");
        const heading = character.profiles.some(profile => novels.has(profile.source)) ?
            "Описания из источников" : "Описания из датабуков";
        return facts + scores + (descriptions ? '<h3>' + e(heading) + '</h3>' + descriptions : "") + auditLinks(character.id);
    }

    function showCharacterPage() {
        const id = new URLSearchParams(location.hash.slice(1)).get("character");
        const character = characters.get(id);
        if (!character) {
            if (!$("character_page").classList.contains("hidden")) tab("characters");
            return;
        }
        $("character_overview").innerHTML = '<header class="panel"><h2>' + e(character.name) +
            '</h2><p lang="ja">' + e(character.ja) + '</p><div class="tags">' + character.factions.map(affiliation =>
                '<span class="chip">' + e(factionLabel(affiliation)) + '</span>').join("") + '</div></header>' +
            characterDetails(character);
        document.title = character.name + " | MangaLex";
        if (detail.open) detail.close();
        tab("character_page");
    }
    const notes = new Map([...data.comparisons, ...data.research].map(item => [item.id, item]));
    const auditItems = data.research.filter(item=>item.v2);
    const auditIndex = new Map();
    for(const item of auditItems){
        const v=item.v2;
        for(const key of new Set([...item.glossary_ids,...item.manga_technique_ids,...v.profile_ids,...v.old_ids,...item.anime,...item.manga,v.source])){
            if(!auditIndex.has(key)) auditIndex.set(key,[]);
            auditIndex.get(key).push(item);
        }
    }
    function auditGroup(items,label="Наблюдения V2"){
        return items.length ? '<section class="audit-group"><h3>'+e(label)+' · '+formatted.format(items.length)+'</h3><div class="catalog">'+noteTiles(items)+'</div></section>':"";
    }
    const knotIndex=new Map();
    const knotItems=data.research.filter(a=>["wdkaly_research","hdr_research","cfyow1_research","cfyow2_research","cfyow3_research","letters_research"].includes(a.section));
    for(const a of knotItems) for(const key of new Set([...a.profiles,...a.glossary_ids,...a.manga_technique_ids,...a.anime,...a.anime.flatMap(ref=>{
        const row=sources.get(ref);
        return [row[5][4],row[5][7]?row[5][4].slice(0,-3)+String(row[5][7]).padStart(3,"0"):null];
    })])){
        if(!key)continue;
        if(!knotIndex.has(key))knotIndex.set(key,[]);
        knotIndex.get(key).push(a);
    }
    function auditLinks(id,selected){
        return auditGroup((knotIndex.get(id)||[]).filter(a=>!selected||noteFromSources(a,selected)),"Разбор новелл")+auditGroup((auditIndex.get(id)||[]).filter(a=>!selected||noteFromSources(a,selected)));
    }
    function auditInfo(item){
        const v=item.v2;
        if(!v)return item.profiles?'<div class="termrefs">'+item.profiles.map(key=>'<a class="smallbtn"'+entryAttributes("character",key)+'>'+e(characters.get(key).name)+'</a>').join(" ")+'</div>':"";
        const links=v.profile_ids.map(key=>'<a class="smallbtn"'+entryAttributes("character",key)+'>'+e(characters.get(key).name)+'</a>');
        for(const key of v.old_ids){
            const route=byPower.has(key)?"power":notes.has(key)?"note":byTerm.has(key)?"term":byTech.has(key)?"tech":null;
            if(route)links.push('<a class="smallbtn"'+entryAttributes(route,key)+'>Сходный материал · '+e(key)+'</a>');
        }
        return '<article class="panel"><strong>'+e(v.origin)+'</strong><p>'+e(v.sections.join(" · "))+'</p>'+
        (v.speaker?'<p>'+e(v.speaker)+'</p>':'')+(v.limits?'<p><b>Границы вывода</b> · '+e(v.limits)+'</p>':'')+
        (v.number_note?'<p><b>Числа в оригинале</b> · '+e(v.number_note)+'</p>':'')+
        (v.context_refs?.length?'<p><a class="smallbtn" target="_blank" rel="noopener" href="#note='+encodeURIComponent(item.id)+'&amp;full=1">Весь фрагмент источника · '+v.context_refs.length+'</a></p>':'')+
        '<p class="muted">'+(v.manual?'Выборочная редакторская сверка':'Наблюдение из аудита V2 · автоматическое сопоставление')+'</p>'+
        v.warnings.map(x=>'<p class="notice">'+e(x)+'</p>').join("")+
        (v.anchor?'<p lang="ja">'+e(v.anchor)+'</p>':'')+'<div class="termrefs">'+links.join(" ")+'</div></article>';
    }
    const animeSceneNotes = new Map();
    for (const note of notes.values()) {
        if (!note.anime_import) continue;
        const scene = note.anime_import.family + ":" + note.anime_import.scene;
        if (!animeSceneNotes.has(scene)) animeSceneNotes.set(scene,[]);
        animeSceneNotes.get(scene).push(note);
    }

    const termSources = D.terms.map((term,index) => {
        const categories = new Set(term.contexts.length ? ["manga"] : []);
        for (const row of byTermIndex[index]) categories.add(sourceCategory(row[1]));
        for (const id of data.anime_glossary.term_notes[term.id] || []) {
            for (const ref of notes.get(id).anime) categories.add(sourceCategory(sources.get(ref)[1]));
        }
        for(const a of knotIndex.get(term.id)||[])for(const ref of a.anime)categories.add(sourceCategory(sources.get(ref)[1]));
        for(const a of auditIndex.get(term.id)||[]){
            if(a.manga.length)categories.add("manga");
            for(const ref of a.anime)categories.add(sourceCategory(sources.get(ref)[1]));
        }
        return categories;
    });
    const glossarySearch = new Map(D.terms.map(term => [term.id,n([
        term.ja,term.reading,term.reading_ru,term.fandom_ru,term.ru,...term.aliases,...term.description
    ].join(" "))]));
    window.renderGlossary = function () {
        const selected = sectionSources.get("terms").selected;
        const query = n($("termq").value.trim());
        const sort = $("sort").value;
        const matches = [];
        for (const [index,term] of D.terms.entries()) {
            if (query && !glossarySearch.get(term.id).includes(query)) continue;
            const labels = [...termSources[index]].filter(source => selected.has(source)).map(source => sourceOptions.get(source));
            if (!labels.length && !termSources[index].size && selected.size === sourceOptions.size) {
                labels.push("Источник уточняется");
            }
            if (labels.length) matches.push({term,labels,rank:query ? glossaryMatchRank(term,query) : 0});
        }
        matches.sort(({term:a,rank:x},{term:b,rank:y}) => x-y ||
            (sort === "freq" ? b.frequency-a.frequency : sort === "ja" ? a.ja.localeCompare(b.ja,"ja") :
                a.first_volume-b.first_volume || a.first_page-b.first_page));
        $("termcount").textContent = "Найдено: " + formatted.format(matches.length) + " из " + formatted.format(D.terms.length);
        $("termresults").innerHTML = matches.map(({term,labels}) => termCard(term,labels.join(" · "))).join("") ||
            '<p class="empty">Нет совпадений.</p>';
    };
    mountSources("terms",$("terms").querySelector(".tools"),renderGlossary);
    window.restoreGlossarySources = values => sectionSources.get("terms").restore(values);
    renderGlossary();

    function notePreviewSources(item) {
        if(item.v2)return item.v2.origin;
        if(["wdkaly_research","hdr_research","cfyow1_research","cfyow2_research","cfyow3_research","letters_research"].includes(item.section))return bookFor(sources.get(item.anime[0])).title+" · с. "+[...new Set(item.anime.map(ref=>{const z=sources.get(ref)[5];return [z[0],z[7]].filter(Boolean).join("–")}))].join(", ");
        return [...new Set([...(item.manga.length ? ["Манга"] : []),...item.anime.map(ref => {
            const row = sources.get(ref);
            return [data.types[row[1]][1], sourcePosition(row)].filter(Boolean).join(" · ");
        })])].join(" / ");
    }
    function noteTiles(items) {
        return items.map(item => '<a class="tile catalog-preview power-tile" data-source-note="' + e(item.id) +
            '"' + entryAttributes("note",item.id) + '><div class="term-ru">' + e(item.title) +
            '</div><div class="preview-description">' + e(previewDescription(item.analysis)) +
            '</div><div class="preview-source">' + e(notePreviewSources(item)) + '</div></a>').join("");
    }
    function importedSceneInfo(item) {
        const info = item.anime_import;
        if (!info) return "";
        const {window,episode,actor,target,reporter,official_context,claims} = info;
        const position = [episode ? "Серия " + episode : "Memories of Nobody",
            window.start && window.end ? window.start + "–" + window.end : null,info.source_file].filter(Boolean).join(" · ");
        const roles = [["Участник по контексту",actor],["Цель по контексту",target],["Говорящий по контексту",reporter]]
            .filter(([,value]) => value).map(([label,value]) => '<dt>' + e(label) + '</dt><dd>' + e(value) + '</dd>').join("");
        const numbers = claims.map(claim => '<li>' + e([claim.meaning_ru,claim.qualification_ru,
            claim.quantity?.value ?? claim.value,claim.quantity?.unit ?? claim.unit,
            claim.reported_by_ru ?? claim.speaker_or_source].filter(value => value != null && value !== "").join(" · ")) + '</li>').join("");
        const siblings = (animeSceneNotes.get(info.family + ":" + info.scene) || []).filter(note => note.id !== item.id);
        return '<article class="panel"><p>' + e(position) + '</p><p class="muted">' +
            e(info.match === "episode_description" ? "Описание эпизода" : "Разметка по контексту японских субтитров") +
            '</p>' + (roles ? '<dl>' + roles + '</dl>' : "") + (numbers ? '<h3>Числа из источника</h3><ul>' + numbers + '</ul>' : "") +
            official_context.filter(link => /^https:\/\//.test(link)).map(link =>
                '<p><a href="' + e(link) + '" target="_blank" rel="noopener">Официальное описание</a></p>').join("") +
            (siblings.length ? '<details><summary>Другие записи группы</summary><div class="catalog">' +
                noteTiles(siblings) + '</div></details>' : "") + '</article>';
    }
    function noteOverview(id) {
        let item = notes.get(id);
        const all=item.v2?.context_refs;
        if(all?.length && new URLSearchParams(location.hash.slice(1)).has("full")){
            const combined=[...new Set([...all,...item.manga,...item.anime])].sort();
            item={...item,v2:{...item.v2,context_refs:[]},manga:combined.filter(k=>manuscript.has(k)),anime:combined.filter(k=>sources.has(k))};
        }
        const citations = uniqueMangaPassages(item.manga.map(ref => manuscript.get(ref))).map(context);
        const terms = item.glossary_ids.map(termId => '<button type="button" data-term="' + e(termId) + '">' +
            e(byTerm.get(termId).ja + " · " + byTerm.get(termId).ru) + '</button>').join("");
        const techniqueLinks = (item.manga_technique_ids || []).map(ref =>
            '<button type="button" data-tech="' + e(ref) + '">' + e(byTech.get(ref).ru) + '</button>').join("");
        const cardLinks = (item.manga_card_ids || []).map(ref =>
            '<button type="button" data-con="' + e(ref) + '">' + e(byCon.get(ref).title) + '</button>').join("");
        return '<h2>' + e(item.title) + '</h2><p class="sourceid">' + e(id) + '</p>' +
            (item.kind ? '<span class="chip">' + e(item.kind) + '</span>' : '') + '<p>' + e(item.analysis) + '</p>' +
            (item.delta ? '<p class="muted">'+e(item.delta.status)+' · '+e(item.delta.sections.join(' · '))+'</p>' +
 (item.delta.commentary?'<p><b>Контекст из аудита</b></p><p>'+e(item.delta.commentary)+'</p>':'')+
 '<p class="muted">Полный диапазон в исходном TXT · '+item.delta.refs.map(ref=>'<a target="_blank" rel="noopener" href="#source='+encodeURIComponent(ref)+'">'+e(ref.split('-').pop())+'</a>').join(' · ')+'</p>' : '')+
 auditInfo(item) + importedSceneInfo(item) +
            (terms ? '<div class="termrefs">' + terms + '</div>' : '') +
            (techniqueLinks || cardLinks ? '<div class="termrefs">' + techniqueLinks + cardLinks + '</div>' : '') +
            (citations.length ? '<h3>Манга</h3>' + citations.join("") : '') +
            (item.anime.length?'<h3>Источники</h3>':'') + item.anime.map(ref => '<article class="panel">'+quote(sources.get(ref),true,true)+'</article>').join("");
    }

    function notePreviews(items, kind) {
        return items.map(item => {
            const names = kind === "tech" ?
                [...new Set(item.manga_technique_ids.map(id => byTech.get(id).ja).filter(Boolean))].join(" / ") : "";
            const labels = new Set(item.anime.map(ref => {
                const row = sources.get(ref);
                return [sourceOptions.get(sourceCategory(row[1])),sourcePosition(row) || ref,row[6]]
                    .filter(Boolean).join(" · ");
            }));
            if (kind === "con" && item.manga.length) {
                const line = manuscript.get(item.manga[0]);
                labels.add("Манга · т. " + line.volume + ", стр. " + line.page);
            }
            const source = e([...labels].join(" / "));
            return '<a class="tile catalog-preview" href="#' + kind + '-note=' + encodeURIComponent(item.id) +
                '" target="_blank" rel="noopener" data-source-note="' + e(item.id) + '">' +
                (names ? '<div class="term-ja" lang="ja" title="' + e(names) + '">' + e(names) + '</div>' : '') +
                '<div class="term-ru" title="' + e(item.title) + '">' + e(item.title) + '</div>' +
                '<div class="preview-source" title="' + source + '">' + source + '</div></a>';
        }).join("");
    }

    const counts = data.stats.counts;
    const byType = counts.by_source_type;
    const sumPrefix = prefix => Object.entries(byType).reduce((sum,[type,count]) =>
        sum + (type.startsWith(prefix) ? count : 0), 0);
    const stats = [
        [D.meta.page_count,"Манга · страницы"],
        [D.meta.source_lines,"Манга · строки"],
        [D.terms.length,"Глоссарий · статьи"],
        [sumPrefix("anime_original_"),"Старое аниме · субтитры"],
        [byType.anime_tybw_subtitles + byType.anime_tybw_encyclopedia_omake,"TYBW · субтитры"],
        [byType.anime_movie_memories_of_nobody,"Фильм · субтитры"],
        [counts.klub_outside_qa_pairs,"Klub Outside · пары"],
        [counts.keyword_cards,"KEY WORD · карточки"],
        [data.databook.page_blocks,"SOULs. · блоки страниц"],
        [data.bootleg.page_blocks,"BOOTLEG · блоки страниц"],
        [data.masked.page_blocks,"MASKED · блоки страниц"],
        [data.unmasked.page_blocks,"UNMASKED · блоки страниц"],
        [data.safwy.page_blocks,"SAFWY I · блоки страниц"],
        [data.safwy_2.page_blocks,"SAFWY II · блоки страниц"],
        [data.dtsts.page_blocks,"The Death Save The Strawberry · страниц PDF"],[data.wdkaly.page_blocks,"WE DO knot ALWAYS LOVE YOU · страниц TXT"],[data.hdr.page_blocks,"THE HONEY DISH RHAPSODY · страниц TXT"],[data.cfyow1.page_blocks,"CFYOW I · страниц TXT"],[data.cfyow2.page_blocks,"CFYOW II · страниц TXT"],[data.letters.page_blocks,"Letters · страниц TXT"],[data.cfyow3.page_blocks,"CFYOW III · страниц TXT"]
    ];
    $("stats").innerHTML = stats.map(([value,label]) =>
        '<div class="stat"><b>' + formatted.format(value) + '</b><span>' + e(label) + '</span></div>').join("");
    const translatedSubtitles = data.records.filter(row => row[0].startsWith("AN-") && row[3]).length;
    $("source_coverage").textContent = formatted.format(data.records.length) + " записей · переведено " +
        formatted.format(translatedSubtitles) + " из " + formatted.format(data.stats.counts.subtitle_cues) +
        " записей субтитров. Классификация смешанных серий предварительна.";
    $("source_form").onsubmit = event => {
        event.preventDefault();
        searchSources();
    };
    $("source_version").onchange = searchSources;
    $("source_method").onchange = searchSources;
    mountSources("sources",$("source_form"),searchSources);
    mountFacet("source_version","Материалы",true);
    mountFacet("source_method","Режим поиска",true);
    searchSources();

    const powerNotes = data.research.filter(item => item.power_classification);
    for (const [id,values] of [
        ["powersub",powerNotes.flatMap(item => item.power_classification.characters)],
        ["powercat",powerNotes.flatMap(item => item.power_classification.categories)],
        ["powertype",powerNotes.map(item => item.power_classification.evidence_type)],
    ]) {
        const select = $(id);
        const options = new Set([...select.options].map(option => option.value).filter(Boolean));
        for (const value of values) options.add(value);
        select.replaceChildren(select.options[0],...[...options].sort((a,b) => a.localeCompare(b,"ru"))
            .map(value => new Option(value,value)));
    }

    for (const [id,field] of [["techrace","races"],["techscope","scope"],["techfamily","families"]]) {
        const values = [...new Set(D.techniques.filter(tech => !tech.catalog_hidden)
            .flatMap(tech => tech.classification[field]))];
        values.sort((a,b) => a.localeCompare(b,"ru"));
        for (const value of values) $(id).add(new Option(value,value));
    }

    for (const [id,label] of [
        ["techvol","Тома"],["techrace","Расы"],["techscope","Тип способности"],["techfamily","Группы техник"],["techkind","Названия техник"],
        ["powervol","Тома"],["powersub","Персонажи"],["powercat","Категории"],["powertype","Типы свидетельств"],
        ["convol","Тома"],["concat","Темы"],
    ]) mountFacet(id,label);
    mountFacet("sort","Сортировка",true);

    function noteFromSources(item, selected) {
        return (item.manga.length > 0 && selected.has("manga")) ||
            item.anime.some(ref => selected.has(sourceCategory(sources.get(ref)[1])));
    }

    function listenForFilters(inputs, update) {
        for (const field of inputs) $(field).addEventListener(field.endsWith("q") ? "input" : "change",update);
    }

    function joinCatalog(resultId, countId, sectionId, candidates, inputs, available, matches, afterUpdate) {
        const update = () => {
            const selected = sectionSources.get(sectionId).selected;
            const showManga = selected.has("manga");
            const result = $(resultId);
            const original = [...result.children].filter(item => item.matches(".tile:not([data-source-note])"));
            const shown = candidates.filter(item => noteFromSources(item,selected) &&
                available(item) && matches(item));
            result.querySelectorAll("[data-source-note]").forEach(item => item.remove());
            original.forEach(item => item.classList.toggle("hidden",!showManga));
            if (shown.length) {
                result.querySelector(".empty")?.remove();
                result.insertAdjacentHTML("beforeend",noteTiles(shown));
            }
            const total = (showManga ? original.length : 0) + shown.length;
            $(countId).textContent = "Найдено карточек: " + formatted.format(total);
            if (!total && !result.querySelector(".empty")) result.insertAdjacentHTML("beforeend",'<p class="empty">Нет совпадений.</p>');
            if (total) result.querySelector(".empty")?.remove();
            afterUpdate(selected,shown);
        };
        mountSources(sectionId,$(sectionId).querySelector(".tools"),update);
        listenForFilters(inputs,update);
        update();
    }
    const noteMatches = (item, query) => {
        if(!query)return true;
        const texts = [item.id,item.title,item.analysis,item.delta?.commentary||"",...(item.delta?.sections||[]),item.v2?.origin||"",item.v2?.speaker||"",...(item.profiles||[]).map(id=>characters.get(id).name),item.v2?.limits||"",...item.manga.map(ref=>manuscript.get(ref)?.ru||""),...item.anime.flatMap(ref => [ref,...sources.get(ref).slice(2,4)])];
        if (item.power_classification) texts.push(...item.power_classification.subjects,...item.power_classification.characters);
        return !query || matchQuality(texts,searchTerms(query));
    };
    const noteVolumes = item => item.manga.map(ref => manuscript.get(ref).volume);
    const techniqueDefinitions = {};
    for (const book of books.values()) {
        for (const [id,refs] of Object.entries(book.technique_definitions)) {
            (techniqueDefinitions[id] ||= []).push(...refs);
        }
    }
    const techniqueEntries = new Map(D.techniques.map(technique => {
        const {id} = technique;
        const evidence = data.technique_sources[id] || {mentions:[],scenes:[],notes:[]};
        const definitions = techniqueDefinitions[id] || [];
        const references = technique.source_references || [];
        const refs = new Set([...evidence.mentions,...evidence.scenes.flatMap(scene => scene.refs),
            ...evidence.notes.flatMap(note => notes.get(note).anime),...definitions,...references,...(auditIndex.get(id)||[]).flatMap(a=>a.anime)]);
        const categories = new Map();
        for (const ref of refs) {
            const row = sources.get(ref);
            const category = sourceCategory(row[1]);
            if (!categories.has(category)) {
                categories.set(category,[sourceOptions.get(category),sourcePosition(row)].filter(Boolean).join(" · "));
            }
        }
        return [id,{...evidence,definitions,references,categories}];
    }));

    window.renderTechniqueCatalog = function () {
        const selected = sectionSources.get("techniques").selected;
        const query = n($("techq").value.trim());
        const sections = new Map(["Общие способности","Личные способности","Предметы и устройства"].map(scope => [scope,[]]));
        let count = 0;
        for (const tech of D.techniques) {
            const {races,scope,families,schrift} = tech.classification;
            if (tech.catalog_hidden ||
                query && !n([tech.ja,tech.reading,tech.reading_ru,tech.fandom_ru,tech.ru,
                    tech.description,tech.kind,schrift ? "Шрифт " + schrift : "",...families].join(" ")).includes(query)) continue;
            if (!allowsFacet("techkind",[tech.ja || tech.named ? "named" : "unnamed"]) ||
                !allowsFacet("techrace",races) || !allowsFacet("techscope",[scope]) ||
                !allowsFacet("techfamily",families) ||
                !allowsFacet("techvol",tech.evidence.map(line => line.volume))) continue;
            const labels = selected.has("manga") && !tech.source_only ? ["manga"] : [];
            for (const [category,label] of techniqueEntries.get(tech.id)?.categories || []) {
                if (selected.has(category)) labels.push(label);
            }
            if (labels.length) {
                sections.get(scope).push({html:techCard(tech,labels),schrift});
                count++;
            }
        }
        const schriftenOnly = $("techfamily").facetSelection.size === 1 && $("techfamily").facetSelection.has("Шрифты");
        $("techresults").innerHTML = [...sections].filter(([,cards]) => cards.length).map(([scope,cards]) =>
            '<section class="tech-scope"><h3>' + e(scope) + '</h3><div class="catalog">' +
            (schriftenOnly ? cards.sort((a,b) => (a.schrift ?? "z").localeCompare(b.schrift ?? "z")) : cards)
                .map(card => card.html).join("") + '</div></section>').join("") || '<p class="empty">Нет совпадений.</p>';
        const scopeItems=[...auditItems,...knotItems.filter(a=>a.delta&&a.manga_technique_ids.length)].filter(a=>(a.v2||a.delta).sections.includes("Техники")&&a.v2?.status!=="ocr_gap"&&noteFromSources(a,selected)&&
            allowsFacet("techvol",noteVolumes(a))&&
            (["techkind","techrace","techscope","techfamily"].every(key=>allowsFacet(key,[]))||
            a.manga_technique_ids.some(id=>{const t=byTech.get(id),c=t.classification;
                return !t.catalog_hidden&&allowsFacet("techkind",[t.ja||t.named?"named":"unnamed"])&&allowsFacet("techrace",c.races)&&allowsFacet("techscope",[c.scope])&&allowsFacet("techfamily",c.families)}))
            && noteMatches(a,query));
        if(scopeItems.length){
            $("techresults").querySelector(".empty")?.remove();
            $("techresults").insertAdjacentHTML("beforeend",auditGroup(scopeItems.filter(a=>a.delta),"Применения и условия в новеллах")+auditGroup(scopeItems.filter(a=>a.v2),"Применения и условия · V2"));
        }
        $("techcount").textContent = "Найдено карточек: " + formatted.format(count+scopeItems.length);
    };
    mountSources("techniques",$("techniques").querySelector(".tools"),renderTechniqueCatalog);
    listenForFilters(["techrace","techscope","techfamily"],renderTechniqueCatalog);
    renderTechniqueCatalog();
    const powerSourceResults = document.createElement("section");
    powerSourceResults.id = "power_source_matches";
    powerSourceResults.hidden = true;
    powerSourceResults.innerHTML = '<h3>Совпадения в источниках</h3>' +
        '<p class="muted">По тексту выбранных источников. Фильтры персонажей, категорий и типов свидетельств уточняют подбор карточек выше.</p>' +
        '<p class="muted" aria-live="polite"></p><div class="catalog"></div>' +
        '<button class="smallbtn" type="button">Показать ещё</button>';
    $("powerresults").after(powerSourceResults);
    const powerSourceCount = powerSourceResults.querySelector('[aria-live]');
    const powerSourceTiles = powerSourceResults.querySelector(".catalog");
    const powerSourceMore = powerSourceResults.querySelector("button");
    const powerSourceJump = document.createElement("button");
    powerSourceJump.className = "smallbtn";
    powerSourceJump.type = "button";
    powerSourceJump.hidden = true;
    powerSourceJump.onclick = () => powerSourceResults.scrollIntoView();
    $("powercount").after(powerSourceJump);
    let powerSourceSearchTimer;

    function searchPowerSources(selected,shown) {
        clearTimeout(powerSourceSearchTimer);
        powerSourceResults.hidden = true;
        powerSourceJump.hidden = true;
        const query = $("powerq").value.trim();
        if (!query || !selected.size) return;
        powerSourceSearchTimer = setTimeout(() => {
            const reviewed = new Set(shown.flatMap(item => item.anime.map(ref => ref.split("#")[0])));
            for (const tile of $("powerresults").querySelectorAll('a[href^="#power="]:not(.hidden)')) {
                for (const line of byPower.get(tile.hash.slice(7)).evidence) {
                    for (const ref of mangaPassageFor(line).refs) reviewed.add(ref);
                }
            }
            const matches = collectSourceResults(query,selected).filter(result => {
                if (result.kind === "manga") return allowsFacet("powervol",[result.row.volume]) &&
                    !mangaPassageFor(result.row).refs.some(ref => reviewed.has(ref));
                return !isBookPage(result.row) && !reviewed.has(result.row[0].split("#")[0]);
            });
            let count = 0;
            powerSourceTiles.replaceChildren();
            const append = () => {
                const batch = matches.slice(count,count + sourceBatchSize);
                powerSourceTiles.insertAdjacentHTML("beforeend",batch.map(result => sourceResultTile(result,query)).join(""));
                count += batch.length;
                powerSourceMore.hidden = count >= matches.length;
            };
            powerSourceMore.onclick = append;
            powerSourceCount.textContent = matches.length ? "Записей: " + formatted.format(matches.length) : "Нет дополнительных совпадений.";
            append();
            powerSourceResults.hidden = false;
            powerSourceJump.textContent = "Совпадения в источниках · " + formatted.format(matches.length);
            powerSourceJump.hidden = !matches.length;
        },180);
    }

    joinCatalog("powerresults","powercount","power", powerNotes,
        ["powerq","powervol","powersub","powercat","powertype"], item =>
            allowsFacet("powervol",noteVolumes(item)) &&
            allowsFacet("powersub",item.power_classification.characters) &&
            allowsFacet("powercat",item.power_classification.categories) &&
            allowsFacet("powertype",[item.power_classification.evidence_type]),
        item => noteMatches(item,$("powerq").value.trim()),searchPowerSources);
    const notesByContradiction = new Map();
    for (const note of data.research) {
        for (const id of note.manga_card_ids) {
            if (!notesByContradiction.has(id)) notesByContradiction.set(id,[]);
            notesByContradiction.get(id).push(note);
        }
    }

    window.renderContradictionCatalog = function () {
        const selected = sectionSources.get("contradictions").selected;
        const query = n($("conq").value.trim());
        const cards = [];
        for (const card of D.contradictions) {
            if (!allowsFacet("convol",card.volumes) || !allowsFacet("concat",[card.category])) continue;
            const related = (notesByContradiction.get(card.id) || []).filter(note =>
                note.anime.some(ref => selected.has(sourceCategory(sources.get(ref)[1]))));
            const labels = new Set(selected.has("manga") ? ["manga"] : []);
            for (const note of related) for (const ref of note.anime) {
                const row = sources.get(ref);
                const category = sourceCategory(row[1]);
                if (selected.has(category)) labels.add([sourceOptions.get(category),sourcePosition(row)].filter(Boolean).join(" · "));
            }
            if (!labels.size || query && !n([card.title,card.analysis,card.possible_explanation,card.category,card.status,
                ...card.subjects,...[...card.claim_a,...card.claim_b].flatMap(row => [row.ja,bare(row.ja),row.ru])].join(" ")).includes(query) &&
                !related.some(note => noteMatches(note,query))) continue;
            cards.push(conCard(card,[...labels]));
        }
        if(allowsFacet("convol",[])&&allowsFacet("concat",[])){
            for(const a of auditItems)if(a.v2.conflict&&noteFromSources(a,selected)&&noteMatches(a,query))cards.push(noteTiles([a]));
        }
        $("conresults").innerHTML = cards.join("") || '<p class="empty">Нет совпадений.</p>';
        $("concount").textContent = "Найдено карточек: " + formatted.format(cards.length);
    };
    mountSources("contradictions",$("contradictions").querySelector(".tools"),renderContradictionCatalog);
    renderContradictionCatalog();

    const researchCategories = new Map([
        ["manga_vs_original","Манга и старое аниме"],
        ["manga_vs_tybw","Манга и TYBW"],
        ["manga_vs_databook","Манга и датабуки"],
        ["databook_research","Разбор датабука SOULs."],
        ["bootleg_research","Разбор датабука BOOTLEG"],
        ["masked_research","Разбор датабука MASKED"],
        ["unmasked_research","Разбор датабука UNMASKED"],
        ["safwy_research","Разбор новеллы SAFWY I"],
        ["compare_novels","SAFWY I и другие источники"],
        ["safwy2_research","Сверка японского текста и перевода SAFWY II"],
        ["compare_safwy2","SAFWY II и другие источники"],
        ["dtsts_research","The Death Save The Strawberry"],["wdkaly_research",data.wdkaly.title],["hdr_research",data.hdr.title],["cfyow1_research",data.cfyow1.title],["cfyow2_research",data.cfyow2.title],["cfyow3_research",data.cfyow3.title],["letters_research",data.letters.title],
        ["compare_dtsts","The Death Save The Strawberry и манга"],
        ["anime_dot_classic","Сцены старого аниме и фильма"],
        ["anime_dot_tybw","Сцены TYBW"],
        ["klub_power_research","Ответы Кубо о силе и способностях"],
        ["research","Сверка источников"],["subtitle_audit","Аудит субтитров"],
    ]);
    for(const category of new Set(auditItems.flatMap(a=>a.v2.sections)))researchCategories.set("v2_"+category,"V2 · "+category);
    const auditSearch=document.createElement("input");
    auditSearch.type="search"; auditSearch.placeholder="Поиск по наблюдениям, участникам и источникам";
    auditSearch.id="audit_search";auditSearch.style.width="100%";
    $("research_filters").before(auditSearch); auditSearch.oninput=()=>renderResearch();
    function renderResearch() {
        const selected = sectionSources.get("source_research").selected;
        const shown = [...notes.values()].filter(item => {
            if(!noteMatches(item,auditSearch.value.trim()))return false;
            if(!item.delta&&deltaFilters.selected.size!==deltaLabels.size)return false;
            if(item.delta&&!researchCategoryFilter.selected.has(item.section))return false;
            if(item.delta&&!item.delta.sections.some(label=>deltaFilters.selected.has(label)))return false;
            if(item.v2)return item.v2.sections.some(label=>researchCategoryFilter.selected.has("v2_"+label))&&noteFromSources(item,selected);
            const category = researchCategories.has(item.section) ? item.section : "research";
            return researchCategoryFilter.selected.has(category) && noteFromSources(item,selected);
        });
        $("research_count").textContent = "Найдено карточек: " + formatted.format(shown.length);
        $("source_notes").innerHTML = shown.length ? noteTiles(shown) : '<p class="empty">Нет совпадений.</p>';
        $("subtitle_audit_candidates").hidden = !researchCategoryFilter.selected.has("subtitle_audit");
        renderSubtitleCandidates();
    }
    const researchCategoryFilter = filterButtons(researchCategories,new Set(researchCategories.keys()),
        "Категории исследования",renderResearch,{expanded:true});
    $("research_filters").append(researchCategoryFilter.container);
    const deltaLabels=new Map([...new Set(knotItems.flatMap(x=>x.delta?.sections||[]))].map(x=>[x,x]));
    const deltaFilters=filterButtons(deltaLabels,new Set(deltaLabels.keys()),"Темы аудита новелл",renderResearch,{expanded:true});
    $("research_filters").append(deltaFilters.container);
    mountSources("source_research",$("research_filters"),renderResearch);
    const auditData = data.subtitle_audit;
    const auditPanel = $("subtitle_audit_candidates");
    const auditEnd = $("audit_candidates_end");
    let auditMode = "claims";
    let visibleAuditRows = [];
    let auditRendered = 0;
    const auditAxes = new Map(auditData.axes.map((label,index) => [index,label]));
    const auditAxisFilter = filterButtons(auditAxes,new Set(auditAxes.keys()),"Признаки",
        renderSubtitleCandidates,{expanded:true});
    $("audit_axes").append(auditAxisFilter.container);
    const auditObserver = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) appendAuditCandidates();
    },{rootMargin:"350px"});
    $("subtitle_audit_summary").textContent =
        "Просканировано записей: " + formatted.format(Object.values(auditData.scanned_by_source).reduce((a,b) => a+b,0)) +
        " · записи с признаками: " + formatted.format(auditData.evidence.length) +
        " · словарные кандидаты: " + formatted.format(auditData.terms.length) +
        " · разобрано вручную: " + formatted.format(auditData.reviewed_notes) +
        ". Совпадения в этом списке требуют чтения сцены и проверки смысла.";

    function renderSubtitleCandidates() {
        if (!auditPanel.open || auditPanel.hidden) return;
        const selected = sectionSources.get("source_research").selected;
        const activeSource = row => selected.has(sourceCategory(row[1]));
        const query = key($("audit_query").value.trim());
        const claims = auditMode === "claims";
        $("audit_claim_mode").setAttribute("aria-pressed",String(claims));
        $("audit_term_mode").setAttribute("aria-pressed",String(!claims));
        $("audit_axes").hidden = !claims;
        const axisMask = [...auditAxisFilter.selected].reduce((mask,i) => mask | (1 << i),0);
        visibleAuditRows = claims ? auditData.evidence.filter(([index,mask]) => {
            const row = data.records[index];
            return (mask & axisMask) && activeSource(row) && (!query || row.slice(0,4).some(value => key(value).includes(query)));
        }) : auditData.terms.flatMap(([surface,reading,signal,count,examples,links]) => {
            const rows = examples.map(i => data.records[i]).filter(activeSource);
            return rows.length && (!query || [surface,reading,...rows.map(row => row[0])].some(value => key(value).includes(query))) ?
                [[surface,reading,signal,count,rows,links]] : [];
        });
        $("audit_count").textContent = "Найдено: " + formatted.format(visibleAuditRows.length);
        $("audit_candidates").replaceChildren();
        auditRendered = 0;
        appendAuditCandidates();
    }

    function appendAuditCandidates() {
        auditObserver.unobserve(auditEnd);
        const end = Math.min(auditRendered + 60,visibleAuditRows.length);
        const cards = visibleAuditRows.slice(auditRendered,end).map(entry => {
            if (auditMode === "claims") {
                const [index,mask] = entry;
                const row = data.records[index];
                const badges = auditData.axes.filter((_,i) => mask & (1 << i)).map(label => '<span class="chip">' + e(label) + '</span>');
                return '<div class="panel">' + badges.join("") + tiles([row],"") + '</div>';
            }
            const [surface,reading,signal,count,rows,links] = entry;
            const examples = rows.map(row => sourceLink(row[0],episodeLabel(row) + " · " + row[0])).join("");
            return '<article class="panel"><div class="term-ja" lang="ja">' + e(surface) + '</div>' +
                (reading ? '<p lang="ja">' + e(reading) + '</p>' : '') + '<p class="muted">' +
                e(signal + " · совпадений в субтитрах: " + formatted.format(count)) + '</p>' +
                (links.length ? termLinks(links.map(id => byTerm.get(id))) :
                    '<p class="muted">Точного совпадения написания в глоссарии нет.</p>') +
                '<div class="tools">' + examples + '</div></article>';
        });
        $("audit_candidates").insertAdjacentHTML("beforeend",cards.join(""));
        auditRendered = end;
        auditEnd.hidden = end >= visibleAuditRows.length;
        if (!auditEnd.hidden) auditObserver.observe(auditEnd);
    }

    $("audit_claim_mode").onclick = () => {auditMode = "claims"; renderSubtitleCandidates();};
    $("audit_term_mode").onclick = () => {auditMode = "terms"; renderSubtitleCandidates();};
    $("audit_query").oninput = renderSubtitleCandidates;
    auditPanel.addEventListener("toggle",renderSubtitleCandidates);
    renderResearch();

    for (const [sectionId,resultId] of [["qa","qalist"]]) {
        const result = $(resultId);
        const empty = document.createElement("p");
        empty.className = "empty hidden";
        empty.textContent = "Нет совпадений.";
        mountSources(sectionId,result,() => {
            const showManga = sectionSources.get(sectionId).selected.has("manga");
            result.classList.toggle("hidden",!showManga);
            empty.classList.toggle("hidden",showManga);
        });
        const filter = sectionSources.get(sectionId);
        result.before(filter.container,empty);
    }

    const mangaMultipliers = $("multresults");
    const additionalMultipliers = document.createElement("div");
    const multiplierCount = document.createElement("p");
    multiplierCount.className = "muted";
    multiplierCount.setAttribute("aria-live","polite");
    function renderMultipliers() {
        const selected = sectionSources.get("multipliers").selected;
        const additional = data.multiplier_records.filter(([ref]) => data.multiplier_contexts[ref]?.[0] !== false &&
            selected.has(sourceCategory(sources.get(ref)[1])));
        const showManga = selected.has("manga");
        mangaMultipliers.classList.toggle("hidden",!showManga);
        multiplierCount.textContent = additional.length ? "Записей из других источников: " + formatted.format(additional.length) :
            showManga ? "" : "Нет совпадений.";
        additionalMultipliers.innerHTML = additional.map(([ref,review]) => '<article class="panel">' +
            '<p class="notice">' + e(review || data.multiplier_contexts[ref][1]) + '</p>' +
            quote(sources.get(ref),true,true) + '</article>').join("");
        additionalMultipliers.insertAdjacentHTML("beforeend",auditGroup(auditItems.filter(a=>a.v2.multiplier&&noteFromSources(a,selected)),"Контексты 倍 · V2"));
    }
    const multiplierFilters = mountSources("multipliers",mangaMultipliers,renderMultipliers);
    mangaMultipliers.before(multiplierFilters.container,multiplierCount,additionalMultipliers);
    renderMultipliers();

    window.openTech = id => window.open(entryAddress("tech",id),"_blank","noopener");
    window.openCon = id => window.open(entryAddress("con",id),"_blank","noopener");

    let activeTechnique;
    const techniqueContexts = document.createElement("div");
    const renderTechniqueContexts = () => {
        if (!activeTechnique) return;
        const selected = sectionSources.get("tech_page").selected;
        $("tech_manga_evidence").classList.toggle("hidden",activeTechnique.source_only || !selected.has("manga"));
        const evidence = techniqueEntries.get(activeTechnique.id);
        const appears = ref => selected.has(sourceCategory(sources.get(ref)[1]));
        const reviewedRefs = new Set(evidence?.scenes.flatMap(scene => scene.refs));
        const scenes = (evidence?.scenes || []).map(scene => {
            const refs = scene.refs.filter(appears);
            return refs.length ? '<article class="panel"><h4>' + e(episodeLabel(sources.get(refs[0]))) + '</h4><p>' + e(scene.text) +
                '</p>' + refs.map(ref => quote(sources.get(ref),true,true)).join("") + '</article>' : "";
        }).join("");
        const audited = (evidence?.notes || []).map(id => notes.get(id)).filter(item => item.anime.some(appears));
        const definitions = (evidence?.definitions || []).filter(appears);
        const novelEvidence = definitions.filter(ref => sources.get(ref)[4] === "novel_entry");
        const databookEvidence = definitions.filter(ref => sources.get(ref)[4] === "databook_entry");
        const referenceRecords = evidence.references.filter(appears);
        const mentions = (evidence?.mentions || []).filter(ref => !reviewedRefs.has(ref) && appears(ref));
        const translated = mentions.filter(ref => sources.get(ref)[3]).length;
        techniqueContexts.innerHTML =
            (scenes ? '<h3>Сцены из аниме</h3>' + scenes : '') +
            (databookEvidence.length ? '<h3>Определения в датабуке</h3>' +
                databookEvidence.map(ref => '<article class="panel">' + quote(sources.get(ref),true,true) + '</article>').join("") : '') +
            (novelEvidence.length ? '<h3>Фрагменты новеллы</h3>' +
                novelEvidence.map(ref => '<article class="panel">' + quote(sources.get(ref),true,true) + '</article>').join("") : '') +
            (referenceRecords.length ? '<h3>Дополнительные источники</h3>' +
                referenceRecords.map(ref => quote(sources.get(ref),true,true)).join("") : '') +
            (audited.length ? '<h3>Сверка с другими источниками</h3><div class="catalog">' + notePreviews(audited,"tech") + '</div>' : '') +
            (mentions.length ? '<details><summary>Совпадения по названию · ' + formatted.format(mentions.length) +
                ' · с переводом ' + formatted.format(translated) + '</summary><p class="muted">Употребления названия в субтитрах.</p>' +
                mentions.map(ref => quote(sources.get(ref),true,true)).join("") + '</details>' : '');
        techniqueContexts.insertAdjacentHTML("beforeend",auditLinks(activeTechnique.id,selected));
    };
    const techniqueFilters = mountSources("tech_page",$("tech_overview"),renderTechniqueContexts);
    techniqueFilters.container.after(techniqueContexts);

    function showTechniquePage() {
        const route = new URLSearchParams(location.hash.slice(1));
        const technique = byTech.get(route.get("tech"));
        const note = notes.get(route.get("tech-note"));
        if (!technique && !note?.manga_technique_ids?.length) {
            if (!$("tech_page").classList.contains("hidden")) tab("techniques");
            return;
        }
        activeTechnique = technique;
        document.title = (technique?.ru || note.title) + " | MangaLex";
        const classification = technique?.classification;
        const tags = classification ? [...classification.races,classification.scope,...classification.families,
            ...(classification.schrift ? ["Шрифт " + classification.schrift] : [])] : [];
        $("tech_overview").innerHTML = technique ? techniqueOverview(technique.id) : noteOverview(note.id);
        if (tags.length) $("tech_overview").querySelector(".meaning").insertAdjacentHTML("afterend",
            '<div class="tags">' + tags.map(label => '<span class="chip">' + e(label) + '</span>').join("") + '</div>');
        techniqueFilters.container.hidden = !technique;
        techniqueContexts.hidden = !technique;
        if (technique) techniqueFilters.enableAll();
        if (detail.open) detail.close();
        tab("tech_page");
    }

    function showContradictionPage() {
        const route = new URLSearchParams(location.hash.slice(1));
        const card = byCon.get(route.get("con"));
        const note = notes.get(route.get("con-note"));
        if (!card && !note?.section.startsWith("manga_vs_")) {
            if (!$("con_page").classList.contains("hidden")) tab("contradictions");
            return;
        }
        document.title = (card?.title || note.title) + " | MangaLex";
        const related = card && notesByContradiction.get(card.id);
        $("con_overview").innerHTML = card ? (card.catalog_subject ? "" : '<p class="muted">Материалы сверки манги</p>') +
            contradictionOverview(card.id) +
            (card.clarification_sources?.length ? '<h3>Ответы и уточнения</h3>' +
                card.clarification_sources.map(ref => quote(sources.get(ref),true,true)).join("") : '') +
            (related?.length ? '<h3>Сопоставление с дополнительными источниками</h3><div class="catalog">' +
                noteTiles(related) + '</div>' : '') : noteOverview(note.id);
        if (detail.open) detail.close();
        tab("con_page");
    }

    function showReferencePage() {
        const route = new URLSearchParams(location.hash.slice(1));
        const rawSource = sources.get(route.get("raw-book-page"));
        const rawPage = isBookPage(rawSource);
        const source = rawPage ? rawSource : sources.get(route.get("source"));
        const note = notes.get(route.get("note"));
        const power = byPower.get(route.get("power") === "v20-power050" ? "v20-power010" : route.get("power"));
        if (!source && !note && !power) {
            if (!$("reference_page").classList.contains("hidden")) tab("sources");
            return;
        }
        const linked = data.dtsts?.segment_links?.[route.get("source")];
        $("reference_overview").innerHTML = source ? (linked && !rawPage ? linked.map(id => sourceOverview(id)).join("") : sourceOverview(source[0],rawPage)) :
            note ? noteOverview(note.id) : powerOverview(power.id) +
            (power.source_references || []).map(ref => '<article class="panel">' + quote(sources.get(ref),true,true) + '</article>').join("");
        $("reference_overview").insertAdjacentHTML("beforeend",auditLinks(source?.[0]||note?.id||power?.id));
        document.title = $("reference_overview").querySelector("h2").textContent + " | MangaLex";
        if (detail.open) detail.close();
        tab("reference_page");
    }

    window.addEventListener("hashchange",showTechniquePage);
    window.addEventListener("hashchange",showContradictionPage);
    window.addEventListener("hashchange",showCharacterPage);
    window.addEventListener("hashchange",showReferencePage);
    showTermPage();
    showTechniquePage();
    showContradictionPage();
    showCharacterPage();
    showReferencePage();
})();

