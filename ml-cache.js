const version="1abd803d18de77a",base=self.registration.scope,prefix="ml-"+base+"-",name=prefix+version;
self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
 await self.clients.claim();
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==name)await caches.delete(key)
})()));
self.addEventListener("message",e=>{
 if(e.data?.version!==version||!["catalog.html","ru.html"].includes(e.data.page))return;
 e.waitUntil((async()=>{
 try{
 const cache=await caches.open(name);
 const files=[e.data.page,...["mobile.css","languages.js","quick-glossary.js","boot.js"].map(x=>"assets/"+x+"?v="+version)];
 await Promise.all(files.map(async f=>{if(!await cache.match(f))await cache.add(f)}));
 }finally{e.ports[0].postMessage(true)}
 })())
});
self.addEventListener("fetch",e=>{
 const req=e.request;if(req.method!=="GET"||!req.url.startsWith(base))return;
 const url=new URL(req.url),path=url.pathname.slice(new URL(base).pathname.length);
 if(path==="catalog.html"||path==="ru.html"){
 e.respondWith(fetch(req).catch(async()=>await (await caches.open(name)).match(path)||Response.error()));return
 }
 if(url.searchParams.get("v")!==version||! /^(assets|data)\//.test(path))return;
 e.respondWith((async()=>{
 const c=await caches.open(name).catch(()=>null);
 const hit=await c?.match(req);if(hit)return hit;
 const res=await fetch(req);
 if(c&&res.ok)try{await c.put(req,res.clone())}catch{}
 return res
 })())
});
