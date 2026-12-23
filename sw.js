/* guarda la app en el teléfono para que abra sin señal */
const C='tekvision-11', BASE=['./','index.html','config.js?v=2','manifest.json','icono.png'],
 LIBS=['jspdf/2.5.1/jspdf.umd.min.js','jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js','exceljs/4.4.0/exceljs.min.js'].map(x=>'https://cdnjs.cloudflare.com/ajax/libs/'+x);
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(async c=>{await c.addAll(BASE.map(u=>new Request(u,{cache:'reload'})));await Promise.allSettled(LIBS.map(u=>c.add(new Request(u,{mode:'cors'}))))}))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('tekvision-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  /* la hoja de Google y el clima nunca se guardan */
  if(u.origin==='https://cdnjs.cloudflare.com'||(u.origin==='https://cdn.jsdelivr.net'&&u.pathname.startsWith('/npm/'))){e.respondWith(caches.match(r.url).then(m=>m||fetch(r.url,{mode:'cors'}).then(x=>{if(x.ok){const y=x.clone();caches.open(C).then(c=>c.put(r.url,y))}return x})));return}
  if(u.origin!==location.origin||!u.pathname.startsWith(new URL('./',location).pathname))return;
  e.respondWith((async()=>{const c=await caches.open(C),k=r.mode==='navigate'?'./':r.url,red=fetch(r,{cache:'no-cache'}).then(x=>{if(x.ok)c.put(k,x.clone());return x});red.catch(()=>{});
    const g=await c.match(k)||await c.match(r.url);if(!g)return red;
    return Promise.race([red.catch(()=>g),new Promise(ok=>setTimeout(()=>ok(g),3000))])})())});
