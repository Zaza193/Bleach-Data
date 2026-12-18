(()=>{
'use strict';
const pending='English translation pending (selected source).',outside='Japanese source only — outside the selected English translation set.',unavailable='Japanese source text unavailable; no English translation.';
const clean=x=>typeof x==='string'&&x.trim()&&!/[А-Яа-яЁё]/u.test(x);
window.mlApplySourceEn=async(d,upgrade)=>{
 if(window.mlLang!=='en')return;
 const packed=window.mlSourceEnPacked;
 if(!packed)throw Error('Missing English source map');
 const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(packed):Uint8Array.from(atob(packed),x=>x.charCodeAt(0));
 const {translated,pending:ids,coverage}=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
 delete window.mlSourceEnPacked;
 const waiting=new Set(ids),map=new Map(Object.entries(translated)),all=new Map(d.supplement.records.map(r=>[r[0],r]));
 const variants=new Map();
 for(const [key,val] of map){
  const dest=val.resolved_source;
  if(dest)variants.set(dest+'\n'+val.ja,val);
 }
 const selected=id=>map.has(id)||waiting.has(id);
 const variantOf=(id,ja)=>{let h=2166136261;for(let i=0;i<ja.length;i++)h=Math.imul(h^ja.charCodeAt(i),16777619)>>>0;return id+'#v:'+h.toString(16)};
 function get(id,ja){const base=map.get(id);const vid=typeof ja==='string'?variantOf(id,ja):null;const row=variants.get(id+'\n'+ja)||(vid&&map.get(vid))||base;if((!ja||!String(ja).trim())&&row?.recovered)ja=row.ja;if(!ja||!String(ja).trim())return unavailable;if(row&&row.ja===ja&&clean(row.en))return row.en;if(clean(ja)&&!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(ja))return ja;if(selected(id)||vid&&selected(vid))return pending;return outside;}
 const title=id=>map.get(id)?.title;
 window.mlSourceEn={text:get,title,selected,coverage,pending,outside,unavailable};
 // Source text slots in the EN runtime only; packed JP and RU remain intact.
 for(const p of d.pages)for(const l of p.lines)l.ru=get(l.id,l.ja);
 for(const p of d.manga_passages)p.ru=get('passage:'+p.refs[0],p.ja);
 for(const r of d.supplement.records){
  const restored=map.get(r[0]);
  if(!r[2]&&restored?.recovered)r[2]=restored.ja;
  r[3]=get(r[0],r[2]);
  if(title(r[0]))r[6]=title(r[0]);
  else if(/^KO-|^KW-/.test(r[0]))r[6]=r[0].startsWith('KO-')?'Klub Outside · Question '+Number(r[0].match(/\d+/)?.[0]):'KEY WORD · '+r[0].slice(3);
  else if(/[А-Яа-яЁё]/u.test(r[6]||''))r[6]=r[0];
 }
 const quote=x=>{if(x&&typeof x.ja==='string'){const id=x.block_id||x.id||x.source_ref||x.ref;if(id)x.ru=get(id,x.ja)}};
 for(const t of d.terms)for(const x of t.contexts||[])quote(x);
 for(const t of d.techniques)for(const x of t.evidence||[])quote(x);
 for(const t of d.power)for(const x of t.evidence||[])quote(x);
 for(const t of [...d.contradictions,...d.manga_research])for(const x of [...(t.claim_a||[]),...(t.claim_b||[])])quote(x);
 for(const t of [...d.issues,...d.multiplier_review])quote(t);
 // Technique and term snippets have their own exact JavaScript-rendered occurrence IDs.
 for(const t of d.revision17?.links||[])for(const [i,x] of (t.excerpts||[]).entries()){
 const v=get('excerpt:'+t.technique_id+':'+t.source_ref+':'+i,x.ja);
 x.ru=[pending,outside,unavailable].includes(v)?get(x.source_ref||t.source_ref,x.ja):v;
}
 for(const category of d.revision17?.categories||[])for(const x of category.sources||[])x.ru=get(x.source_ref,x.ja);
 for(const t of upgrade?.terms||[])t.ru=get('term-excerpt:'+t.term_id+':'+t.ref,t.ja);
 // R18 editorial character summaries are never used as quote translations.
 const sourceText=new Map(d.pages.flatMap(p=>p.lines).flatMap(l=>[[l.id,l.ja],[l.block_id,l.ja]]).filter(x=>x[0]&&x[1]));
 for(const r of d.supplement.records)sourceText.set(r[0],r[2]);
 for(const [cid,c] of Object.entries(upgrade?.characters||{})){
   for(const section of ["biography","techniques","power","relations","battles"]){
     const groups=new Map();
     for(const x of c[section]||[]){
       const id="character:"+cid+":"+section+":"+x.id;
       if(!selected(id)){groups.set(Symbol(),x);continue}
       if(!groups.has(id))groups.set(id,{...x,refs:[...(x.refs||[])]});
       else {
         const old=groups.get(id);old.refs=[...new Set([...old.refs,...(x.refs||[])])];
         old.preview_refs=[...new Set([...(old.preview_refs||[]),...(x.preview_refs||[])])];
       }
     }
     c[section]=[...groups].map(([id,x])=>{
       if(typeof id!=="string")return x;
       const ja=[...new Set((x.refs||[]).map(ref=>sourceText.get(ref)).filter(t=>t&&/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t)))].join("\n");
       const text=get(id,ja);x.text=text===pending||text===outside||text===unavailable?text:"Source passage(s), English: "+text;
       if(title(id))x.title={...(typeof x.title==="object"?x.title:{}),en:title(id)};
       return x;
     });
   }
 }
 const chars=[...d.characters,...Object.values(upgrade?.characters||{})];
 for(const c of chars){
  for(const p of c.profiles||[]){
   for(const x of p.descriptions||[]){const source=all.get(x.ref);x.text=source?get(x.ref,source[2]):unavailable;}
   if(p.personal_data)for(const [k,v] of Object.entries(p.personal_data)){const id='profile:'+c.id+':'+(p.bio_ref||'')+':'+k;const row=map.get(id);p.personal_data[k]=row?.en||(/[А-Яа-яЁё]/u.test(String(v))?pending:v)}
   if(/[А-Яа-яЁё]/u.test(p.variant||''))p.variant='Profile';
  }
 }
 for(const el of document.querySelectorAll('[data-ml-en-source]')){
   const source=all.get(el.dataset.mlEnSource);const ja=el.dataset.mlEnJa||source?.[2]||"";
   el.textContent=el.dataset.mlEnSource+" — "+ja+"\n"+get(el.dataset.mlEnSource,ja);
 }
};
})();
