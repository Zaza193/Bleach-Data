// Rebuild the fast glossary whenever the full dataset changes (Node.js).
const fs = require('node:fs');
const {gunzipSync,gzipSync} = require('node:zlib');
const path = require('node:path');
const repo=path.resolve(__dirname,'..');
const read = p => fs.readFileSync(path.join(repo,p),'utf8');
const parts = fs.readdirSync(path.join(repo,'data')).filter(p=>/^part-\d+\.js$/.test(p)).sort();
if (!parts.length) throw Error('Missing dataset');
const packed = Buffer.concat(parts.map((p,i)=>{
    const part=read('data/'+p).match(/mangaLexChunks\[(\d+)\]\s*=\s*"([A-Za-z0-9+/=]+)"\s*;?\s*$/);
    if (!part || Number(part[1])!==i) throw Error('Unexpected base64 chunk '+p);
    return Buffer.from(part[2],'base64');
}));
const d=JSON.parse(gunzipSync(packed));
const data=d.supplement;
const norm=x=>String(x??'').normalize('NFKC').toLowerCase();
const source=index=>data.types[index][0].startsWith('klub_outside_')?'klub_outside_qa':String(index);
const sourceNames=new Map([['manga','Манга']]);
data.types.forEach(([id,label],i)=>sourceNames.set(source(i),source(i)==='klub_outside_qa'?'Ответы Кубо':id==='anime_broadcast_excluded'?'Непроверенные фрагменты телеэфира':label));
const rows=new Map(data.records.map(row=>[row[0], row]));
const notes=new Map([...data.comparisons,...data.research].map(n=>[n.id,n]));
const sourceSets=d.terms.map(t=>new Set(t.contexts.length?['manga']:[]));
for(const row of data.records) for(const i of row[8]) sourceSets[i].add(source(row[1]));
const names=t=>[t.ja,t.reading,t.reading_ru,t.fandom_ru,t.ru,...t.aliases];
function summary(value) {
  const full=String(value||'').trim();
  const sentence=full.match(/^.*?[.!?](?=\s+\p{Lu}|$)/u)?.[0]||full;
  return sentence.length>170?sentence.slice(0,167).trimEnd()+'…':sentence;
}
const byTerm=new Map(d.terms.map((t,i)=>[t.id,i]));
for(const a of data.research)if(a.v2||["wdkaly_research","hdr_research","cfyow1_research","cfyow2_research","cfyow3_research"].includes(a.section))for(const id of a.glossary_ids){
 const set=sourceSets[byTerm.get(id)];
 if(a.manga.length)set.add('manga');
 for(const ref of a.anime)set.add(source(rows.get(ref)[1]));
}
const terms=d.terms.map((t,i)=>{
  for (const id of data.anime_glossary.term_notes[t.id]||[])
    for (const ref of notes.get(id).anime) sourceSets[i].add(source(rows.get(ref)[1]));
  return [t.id,t.ja,t.ru,t.reading,t.fandom_ru||t.reading_ru||'',summary(t.description[0])||t.cat,t.cat,t.scope,
    t.first_volume,t.first_page,t.frequency,names(t).map(norm),norm([...names(t),...t.description].join(' ')),
    [...sourceSets[i]],t.reading_ru||''];
});
if (new Set(terms.map(t=>t[0])).size!==d.terms.length) throw Error('Duplicate term ID');
const stats=[d.meta.page_count,d.meta.source_lines,d.meta.term_count,d.meta.term_occurrences,d.meta.contradiction_count];
const result=JSON.stringify({stats,sources:[...sourceNames],terms});
const out=path.join(repo,'data','glossary-index-v1.json.gz');
fs.writeFileSync(out,gzipSync(result,{level:9}));
console.log(terms.length+' terms; '+fs.statSync(out).size+' gzip bytes');
// Share the actual catalog controls and card templates with the full reader.
const reader=read('assets/reader.js'), supplement=read('assets/supplement.js').replaceAll('\r\n','\n');
function between(text,start,end){
  const i=text.indexOf(start),j=text.indexOf(end,i);
  if(i<0||j<=i)throw Error('Missing glossary helper '+start);
  return text.slice(i,j);
}
const shared=between(reader,'function previewDescription(','function techCard(')+
  between(supplement,'function filterButtons(','    document.addEventListener("click", event => {\n        if (!event.target.closest(".filter-group"))')+
  between(supplement,'function mountFacet(','    function termExplanation(');
const startup=read('tools/glossary-start.cjs').replace('/*shared*/',()=>shared);
fs.writeFileSync(path.join(repo,'assets/quick-glossary.js'),startup);
// Local file previews cannot fetch a gzip file.
fs.writeFileSync(path.join(repo,'data/glossary-local.js'),"window.localGlossaryGzip='"+fs.readFileSync(out).toString('base64')+"';\n");
