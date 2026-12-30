/* Cache only the static app shell. Auth and REST responses are never intercepted. */
const CACHE='cf-40-beta1-build30-a1-brand-preview-1';
const assets=['./','index.html','app.js','accounts.js','memberships.js','prayer.js','approvals.js','health-questions.js','health.js','share.js','account.js','groups.js','push.js','messages.js','sweet-savvy.js','facilitator.js','events.js','publications.js','submissions.js','library.js','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs','vendor/mammoth-1.13.0.min.js','vendor/dompurify-3.5.1.min.js','directory.js','vendor/supabase-2.120.0.js','heartland-pastors-logo.png','crossroads-app-qr.png','horizontal.png','vertical.png','pathway.png','icon.png','manifest.json','pathway-booklet.pdf','healthy-church-playbook.pdf'];
assets.push(...Array.from({length:15},(_,i)=>'cf-'+String(i+1).padStart(3,'0')+'.pdf'));
assets.push(...assets.filter(asset=>(asset.endsWith('.js')||asset.endsWith('.mjs'))).map(asset=>asset+'?v=4.0-beta1-b30-a1'));
assets.push('library.js?v=4.0-beta1-b30-a1-constitution','app.js?v=brand-preview-1','account.js?v=brand-preview-1','brand.css','brand.css?v=brand-preview-1','brand-fonts/fonts.css','brand-fonts/fonts.css?v=brand-preview-1','brand-fonts/anton-latin-ext.woff2','brand-fonts/anton-latin.woff2','brand-fonts/anton-vietnamese.woff2','brand-fonts/inter-cyrillic-ext.woff2','brand-fonts/inter-cyrillic.woff2','brand-fonts/inter-greek-ext.woff2','brand-fonts/inter-greek.woff2','brand-fonts/inter-latin-ext.woff2','brand-fonts/inter-latin.woff2','brand-fonts/inter-vietnamese.woff2');
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('cf-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);
 // Only exact, explicitly listed static URLs are cached, including this release’s script versions.
 if(url.origin!==self.location.origin||url.hash)return;
 if(!assets.some(asset=>new URL(asset,self.registration.scope).href===url.href))return;
 event.respondWith(fetch(event.request).then(response=>{
  if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(event.request,copy)))}
  return response;
 }).catch(()=>caches.match(event.request).then(response=>response||Response.error())));
});

self.addEventListener('push',event=>{
 let value={};try{value=event.data?.json()||{}}catch{}
 const test=value.body==='Push notifications are working on this device.';
 const url=new URL('./#messages',self.location.href).href;
 event.waitUntil(self.registration.showNotification('Crossroads Fellowship',{
  body:test?'Push notifications are working on this device.':'A new message is available. Open the app to read it.',
  icon:'./icon.png',badge:'./icon.png',tag:typeof value.tag==='string'&&/^crossroads-[a-f0-9-]+$/.test(value.tag)?value.tag:undefined,data:{url}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();const url=new URL('./#messages',self.location.href).href;
 event.waitUntil((async()=>{const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});const tab=tabs.find(x=>new URL(x.url).origin===self.location.origin);if(tab){await tab.navigate(url);return tab.focus()}return self.clients.openWindow(url)})());
});
