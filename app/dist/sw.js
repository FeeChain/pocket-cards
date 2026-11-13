const CACHE='pocket-cards-v11';
const ASSETS=["./", "index.html", "credits.html", "styles.css", "app.js", "catalog.js", "learning-groups.js", "device-store.js", "sync-service.js", "mobile.css", "libraries.json", "cards.json", "icon.svg", "manifest.webmanifest", "icon-192.png", "icon-512.png", "images/bird.svg", "images/rabbit.svg", "images/butterfly.svg", "images/frog.svg", "images/turtle.svg", "images/snail.svg", "images/bee.svg", "images/owl.svg", "images/bag.svg", "images/pencil.svg", "images/cup.svg", "images/umbrella.svg", "images/ball.svg", "images/chair.svg", "images/shoe.svg", "images/hat.svg", "images/sun.svg", "images/moon.svg", "images/star.svg", "images/cloud.svg", "images/tree.svg", "images/flower.svg", "images/leaf.svg", "images/apple.svg", "images/sprout.svg", "images/missing.svg"];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('pocket-cards-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||event.request.headers.has('Authorization'))return;
 const relative=url.pathname.slice(self.registration.scope.length-new URL(self.registration.scope).origin.length);
 if(!ASSETS.includes(relative)&&relative!=='')return;
 event.respondWith(fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(event.request,copy)));}return response;}).catch(()=>caches.match(event.request).then(cached=>cached||(event.request.mode==='navigate'?caches.match('index.html'):new Response('Offline',{status:503})))));
});
