const CACHE='miteinander-a1-v3-7';
const CORE=['./','./index.html','./app.js?v=3.7','./styles.css?v=3.7','./words.json','./schreiben.json','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.origin===location.origin||/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){
    // network first (fresh data after updates), but don't hang on a weak connection ("lie-fi" in a hospital / U-Bahn):
    // if the network hasn't answered in 3.5 s and a cached copy exists, use the cache; the network answer still refreshes the cache
    e.respondWith(new Promise(resolve=>{
      let done=false;
      const fromCache=()=>caches.match(r).then(m=>m||(r.mode==='navigate'?caches.match('./index.html'):undefined));
      const net=fetch(r).then(n=>{if(n.ok||n.type==='opaque'){const cp=n.clone();caches.open(CACHE).then(c=>c.put(r,cp))}if(!done){done=true;resolve(n)}return n});
      net.catch(()=>fromCache().then(m=>{if(!done){done=true;resolve(m||Response.error())}}));
      setTimeout(()=>{if(done)return;fromCache().then(m=>{if(m&&!done){done=true;resolve(m)}})},3500);
    }));
  }
});
