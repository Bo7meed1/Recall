/*
 * RECALL service worker.
 * - App shell is precached for reliable offline use.
 * - Navigations are network-first so a new deploy is never masked by a
 *   stale page; static assets are stale-while-revalidate.
 * - Updates activate immediately (skipWaiting + clients.claim) and the
 *   page reloads once on controllerchange, so a deploy is never stuck
 *   behind a missed update banner. Local IndexedDB data is never
 *   touched by cache updates.
 * - Web Share Target saves straight into the same IndexedDB the app uses.
 */
importScripts('recall-core.js');

const VERSION = 'recall-v29';
const FONT_CACHE = 'recall-fonts-v1';
const SHELL = [
  './',
  'index.html',
  'app.css',
  'recall-core.js',
  'app.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== VERSION && key !== FONT_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

async function trimCache(name, maxEntries) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - maxEntries)).map((k) => cache.delete(k)));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method === 'POST' && url.origin === self.location.origin &&
      url.pathname.endsWith('/share-target')) {
    event.respondWith(handleShare(request));
    return;
  }
  if (request.method !== 'GET') return;

  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') {
      event.respondWith(
        fetch(request)
          .then((response) => {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put('index.html', copy));
            return response;
          })
          .catch(() => caches.match('index.html', { ignoreSearch: true }))
      );
      return;
    }
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((hit) => {
        const network = fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        }).catch(() => hit || Response.error());
        return hit || network;
      })
    );
    return;
  }

  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        const network = fetch(request).then((response) => {
          if (response.ok || response.type === 'opaque') {
            cache.put(request, response.clone()).then(() => trimCache(FONT_CACHE, 24));
          }
          return response;
        }).catch(() => hit || Response.error());
        return hit || network;
      })
    );
  }
});

/* ---------------- Web Share Target ---------------- */

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('recall', 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      const items = db.objectStoreNames.contains('items')
        ? request.transaction.objectStore('items')
        : db.createObjectStore('items', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('cols')) db.createObjectStore('cols', { keyPath: 'id' });
      for (const index of ['kind', 'created', 'hash', 'fav']) {
        if (!items.indexNames.contains(index)) items.createIndex(index, index);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function addItem(fields, hash, legacyHash) {
  const db = await openDb();
  return new Promise((resolve) => {
    const tx = db.transaction('items', 'readwrite');
    const store = tx.objectStore('items');
    let duplicate = false;
    const cursorRequest = store.openCursor();
    cursorRequest.onsuccess = (event) => {
      const cursor = event.target.result;
      if (cursor) {
        if (cursor.value.hash === hash || cursor.value.hash === legacyHash ||
            cursor.value.legacyHash === legacyHash) duplicate = true;
        cursor.continue();
      } else if (!duplicate) {
        store.put({
          desc: '', tags: [], col: '', category: '', fav: 0, status: 'new',
          created: Date.now(), id: crypto.randomUUID(), hash, legacyHash,
          text: '', url: '', related: [], relatedRejected: [], ...fields
        });
      }
    };
    tx.oncomplete = () => resolve(duplicate ? 0 : 1);
    tx.onerror = tx.onabort = () => resolve(0);
  });
}

async function makeThumb(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(bitmap.width * scale)),
      Math.max(1, Math.round(bitmap.height * scale))
    );
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.7 })).arrayBuffer());
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return 'data:image/jpeg;base64,' + btoa(binary);
  } catch (e) {
    return '';
  }
}

async function handleShare(request) {
  let saved = 0;
  try {
    const form = await request.formData();
    const title = String(form.get('title') || '').slice(0, 200);
    const text = String(form.get('text') || '').slice(0, 20000).trim();
    const sharedUrl = String(form.get('url') || '').trim();
    const core = self.RecallCore;

    let link = '';
    const match = (sharedUrl || text).match(/https?:\/\/[^\s]+/);
    if (match) link = core.safeHttpUrl(match[0]);

    const files = form.getAll('media').filter((f) => f && f.name && f.size && f.size <= 104857600);
    // Files carry the shared text/link as their caption instead of creating
    // a second item; text/link alone still save as their own item.
    if (!files.length && link) {
      const legacy = core.sha256Hex(new TextEncoder().encode('link' + core.normalizeText(link)));
      saved += await addItem(
        { kind: 'link', title: title || new URL(link).hostname, url: link, text: text.replace(link, '').trim().slice(0, 500) },
        core.hashText('link' + core.normalizeText(link)),
        legacy
      );
    } else if (!files.length && text) {
      const legacy = core.sha256Hex(new TextEncoder().encode('text' + core.normalizeText(text)));
      saved += await addItem(
        { kind: 'text', title: title || text.slice(0, 40), text },
        core.hashText('text' + core.normalizeText(text)),
        legacy
      );
    }

    for (const file of files) {
      const kind = file.type.startsWith('image/') ? 'image'
        : file.type.startsWith('video/') ? 'video'
        : file.type.startsWith('audio/') ? 'audio' : 'doc';
      const legacyBytes = new Uint8Array(await file.slice(0, 4194304).arrayBuffer());
      const legacy = core.sha256Hex(legacyBytes) + '-' + file.size;
      const hash = await core.hashBlob(file);
      saved += await addItem(
        {
          kind,
          title: (title || text.replace(link, '').trim().slice(0, 40) ||
            (kind === 'image' ? 'صورة مشاركة' : kind === 'video' ? 'فيديو مشاركة' : file.name)).slice(0, 80),
          text: text.replace(link, '').trim().slice(0, 2000), url: link,
          blob: file, fname: file.name, mime: file.type,
          thumb: kind === 'image' ? await makeThumb(file) : ''
        },
        hash,
        legacy
      );
    }
  } catch (e) {
    // A failed share still returns the user to the app; nothing is half-saved
    // because each item is written in its own transaction.
  }
  return Response.redirect(new URL('./?shared=' + saved, self.registration.scope).href, 303);
}
