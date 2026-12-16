const V='recall-v5',F='recall-fonts',SHELL=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V&&x!==F).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
if(r.method==='POST'&&u.origin===location.origin&&u.pathname.endsWith('/share-target')){e.respondWith(share(r));return}
if(r.method!=='GET')return;
if(u.origin===location.origin){e.respondWith(caches.match(r,{ignoreSearch:true}).then(hit=>{const net=fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res}).catch(()=>hit||(r.mode==='navigate'?caches.match('index.html'):Response.error()));return hit||net}));return}
if(/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))e.respondWith(caches.open(F).then(async c=>{const hit=await c.match(r),net=fetch(r).then(res=>{c.put(r,res.clone());return res}).catch(()=>hit||Response.error());return hit||net}))});
// Web Share Target: validate, save to IndexedDB immediately, redirect into the app (AI analysis runs inside the app)
const norm=s=>(s||'').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/[^\p{L}\p{N}\s]/gu,' ');
const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open('recall',1);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('items'))d.createObjectStore('items',{keyPath:'id'});if(!d.objectStoreNames.contains('cols'))d.createObjectStore('cols',{keyPath:'id'})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function add(o,buf,suf=''){const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(b=>b.toString(16).padStart(2,'0')).join('')+suf,d=await idb();
return new Promise(res=>{const t=d.transaction('items','readwrite'),s=t.objectStore('items');let dup=false;
s.openCursor().onsuccess=e=>{const c=e.target.result;if(c){if(c.value.hash===h)dup=true;c.continue()}else if(!dup)s.put({desc:'',tags:[],col:'',fav:0,status:'new',created:Date.now(),id:crypto.randomUUID(),hash:h,text:'',url:'',...o})};
t.oncomplete=()=>res(dup?0:1);t.onerror=t.onabort=()=>res(0)})}
async function thumb(f){try{const b=await createImageBitmap(f),s=Math.min(1,480/Math.max(b.width,b.height)),c=new OffscreenCanvas(Math.round(b.width*s),Math.round(b.height*s));c.getContext('2d').drawImage(b,0,0,c.width,c.height);const u=new Uint8Array(await(await c.convertToBlob({type:'image/jpeg',quality:.7})).arrayBuffer());let x='';for(const v of u)x+=String.fromCharCode(v);return'data:image/jpeg;base64,'+btoa(x)}catch(e){return''}}
async function share(req){let n=0;try{const f=await req.formData(),title=String(f.get('title')||'').slice(0,200),text=String(f.get('text')||'').slice(0,20000).trim(),url=String(f.get('url')||'').trim(),enc=s=>new TextEncoder().encode(s);
let link=null;const m=(url||text).match(/https?:\/\/[^\s]+/);try{if(m){const x=new URL(m[0]);if(/^https?:$/.test(x.protocol))link=x.href}}catch(e){}
if(link)n+=await add({kind:'link',title:title||new URL(link).hostname,url:link,text:text.replace(link,'').trim().slice(0,500)},enc('link'+norm(link)));
else if(text)n+=await add({kind:'text',title:title||text.slice(0,40),text},enc('text'+norm(text)));
for(const file of f.getAll('media')){if(!file||!file.name||!file.size||file.size>104857600)continue;const k=file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':file.type.startsWith('audio/')?'audio':'doc';n+=await add({kind:k,title:file.name,blob:file,fname:file.name,mime:file.type,thumb:k==='image'?await thumb(file):''},await file.slice(0,4194304).arrayBuffer(),'-'+file.size)}}catch(e){}
return Response.redirect(new URL('./?shared='+n,self.registration.scope).href,303)}
