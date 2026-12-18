/*
 * RECALL core utilities.
 * Dependency-free and environment-agnostic: used by the app, the service
 * worker (importScripts), and the Node test suite. No user data leaves the
 * device through anything in this file.
 */
(function (root) {
  'use strict';

  var KINDS = ['text', 'image', 'video', 'audio', 'doc', 'link'];

  /* ---------------- text normalization ---------------- */

  function normalizeText(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[إأآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/چ/g, 'ج').replace(/گ/g, 'ك').replace(/پ/g, 'ب').replace(/ڤ/g, 'ف')
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
      .replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); })
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stem(word) {
    return word.length > 3 ? word.replace(/^ال/, '') : word;
  }

  function tokenize(value) {
    var normalized = normalizeText(value);
    if (!normalized) return [];
    return normalized.split(' ').map(stem).filter(function (w) { return w.length > 1; });
  }

  function safeHttpUrl(value) {
    try {
      var url = new URL(String(value || ''));
      return (url.protocol === 'http:' || url.protocol === 'https:') ? url.href : '';
    } catch (e) {
      return '';
    }
  }

  function domainOf(value) {
    try { return new URL(String(value || '')).hostname.replace(/^www\./, ''); }
    catch (e) { return ''; }
  }

  /* ---------------- incremental SHA-256 ----------------
   * crypto.subtle.digest() needs the whole file in memory at once. This
   * small incremental implementation lets RECALL fingerprint a 100 MB file
   * in 1 MiB slices without blocking the interface or duplicating the blob.
   */
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  function Sha256() {
    this.h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    this.buf = new Uint8Array(64);
    this.bufLen = 0;
    this.total = 0;
    this.w = new Int32Array(64);
  }

  Sha256.prototype._block = function (bytes, offset) {
    var w = this.w, i, t;
    for (i = 0; i < 16; i++) {
      var j = offset + i * 4;
      w[i] = (bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3];
    }
    for (i = 16; i < 64; i++) {
      var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    var a = this.h[0], b = this.h[1], c = this.h[2], d = this.h[3];
    var e = this.h[4], f = this.h[5], g = this.h[6], h = this.h[7];
    for (t = 0; t < 64; t++) {
      var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      var ch = (e & f) ^ (~e & g);
      var temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
      var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      var maj = (a & b) ^ (a & c) ^ (b & c);
      var temp2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0;
      d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }
    this.h[0] = (this.h[0] + a) | 0; this.h[1] = (this.h[1] + b) | 0;
    this.h[2] = (this.h[2] + c) | 0; this.h[3] = (this.h[3] + d) | 0;
    this.h[4] = (this.h[4] + e) | 0; this.h[5] = (this.h[5] + f) | 0;
    this.h[6] = (this.h[6] + g) | 0; this.h[7] = (this.h[7] + h) | 0;
  };

  Sha256.prototype.update = function (chunk) {
    var bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
    this.total += bytes.length;
    var offset = 0;
    if (this.bufLen) {
      var take = Math.min(64 - this.bufLen, bytes.length);
      this.buf.set(bytes.subarray(0, take), this.bufLen);
      this.bufLen += take;
      offset = take;
      if (this.bufLen === 64) { this._block(this.buf, 0); this.bufLen = 0; }
    }
    while (offset + 64 <= bytes.length) {
      this._block(bytes, offset);
      offset += 64;
    }
    if (offset < bytes.length) {
      this.buf.set(bytes.subarray(offset), 0);
      this.bufLen = bytes.length - offset;
    }
    return this;
  };

  Sha256.prototype.digestHex = function () {
    var bitLenHi = Math.floor(this.total / 0x20000000);
    var bitLenLo = (this.total << 3) >>> 0;
    var padLen = this.bufLen < 56 ? 56 - this.bufLen : 120 - this.bufLen;
    var tail = new Uint8Array(padLen + 8);
    tail[0] = 0x80;
    var view = new DataView(tail.buffer);
    view.setUint32(padLen, bitLenHi >>> 0);
    view.setUint32(padLen + 4, bitLenLo);
    // Feed padding through a copy of the state so digestHex stays idempotent-ish.
    var clone = new Sha256();
    clone.h = this.h.slice(); clone.buf.set(this.buf); clone.bufLen = this.bufLen; clone.total = this.total;
    clone.update(tail);
    return clone.h.map(function (x) {
      return (x >>> 0).toString(16).padStart(8, '0');
    }).join('');
  };

  function sha256Hex(bytes) {
    return new Sha256().update(bytes).digestHex();
  }

  function yieldToUi() {
    return new Promise(function (resolve) { setTimeout(resolve, 0); });
  }

  async function hashBlob(blob, onProgress) {
    var hasher = new Sha256();
    var chunkSize = 1024 * 1024;
    var offset = 0;
    while (offset < blob.size) {
      var slice = blob.slice(offset, Math.min(blob.size, offset + chunkSize));
      hasher.update(new Uint8Array(await slice.arrayBuffer()));
      offset += slice.size;
      if (onProgress) onProgress(blob.size ? offset / blob.size : 1);
      if (offset < blob.size) await yieldToUi();
    }
    if (!blob.size) hasher.update(new Uint8Array(0));
    return 'sha256:' + hasher.digestHex();
  }

  function hashText(text) {
    return 'sha256:' + sha256Hex(new TextEncoder().encode(String(text || '')));
  }

  /* ---------------- local retrieval ---------------- */

  function fieldText(item, options) {
    options = options || {};
    var collection = options.collectionLabel ? options.collectionLabel(item.col) : (item.col || '');
    return {
      title: normalizeText(item.title),
      tags: normalizeText((item.tags || []).join(' ')),
      group: normalizeText(collection + ' ' + (item.category || '')),
      desc: normalizeText(item.desc),
      body: normalizeText((item.text || '') + ' ' + (item.ocr || '') + ' ' + (item.transcript || '')),
      url: normalizeText(item.url || ''),
      kind: normalizeText((options.kindWords && options.kindWords[item.kind]) || item.kind || '')
    };
  }

  /*
   * Rank memories for a natural-language query without any network call.
   * options: { synonyms: string[][], stopWords: Set<string>, kindWords,
   *            collectionLabel, boostIds: string[], limit }
   */
  // Iraqi-dialect question filler: words that frame a request but never
  // describe the saved thing itself ("وين حطيت...", "دزلي الصورة اللي بيها").
  var FILLER = new Set(('شنو شو شلون شوكت وين وينه وينها حطيت خليت دزلي دز طلعلي جيبلي وريني شوفني ' +
    'اريد اريدك ابي عندي اكو ماكو مال مالتي مالي ماله مالها بيه بيها بي اللي الي هاي هذا هذي ذاك ' +
    'كنت جان صار سويت حفظته حفظتها خزنته من في على عن لي اليه بخصوص كل شي شغله').split(' '));
  var INTENTS = [
    ['phone', /(رقم|موبايل|هاتف|تلفون|تليفون|جوال|phone|mobile|number)/],
    ['image', /(صوره|صورة|سكرين|لقطه|لقطة|screenshot|photo|image|picture)/],
    ['link', /(رابط|لينك|موقع|link|url|website)/],
    ['code', /(رمز|كود|code|otp|pin)/],
    ['video', /(فيديو|مقطع|video|clip)/],
    ['audio', /(صوت|تسجيل|audio|voice|recording)/],
    ['doc', /(ملف|مستند|pdf|file|document)/]
  ];
  function parseIntent(query) {
    var q = normalizeText(query);
    for (var i = 0; i < INTENTS.length; i++) if (INTENTS[i][1].test(q)) return INTENTS[i][0];
    return '';
  }

  function rankMemories(items, query, options) {
    options = options || {};
    var stop = new Set(options.stopWords || []);
    FILLER.forEach(function (w) { stop.add(stem(w)); });
    var normalizedQuery = normalizeText(query);
    var terms = new Map();
    tokenize(query).forEach(function (word) {
      if (!stop.has(word)) terms.set(word, 1);
    });
    (options.synonyms || []).forEach(function (group) {
      var hit = group.some(function (member) {
        return member.indexOf(' ') >= 0
          ? normalizedQuery.indexOf(member) >= 0
          : terms.has(member);
      });
      if (hit) group.forEach(function (member) {
        if (!terms.has(member)) terms.set(member, 0.55);
      });
    });

    var boost = new Set(options.boostIds || []);
    var intent = parseIntent(query);
    var entityTokens = new Set();
    extractEntities(items || []).forEach(function (e) {
      if (terms.has(e.token)) entityTokens.add(e.token);
    });
    var weights = { title: 7, tags: 6, group: 4, desc: 3.5, body: 2.5, url: 2, kind: 1.5 };
    var phrase = normalizedQuery.length > 3 ? normalizedQuery : '';

    var ranked = (items || []).map(function (item) {
      var fields = fieldText(item, options);
      var score = 0;
      var matched = [];
      terms.forEach(function (weight, term) {
        var best = 0;
        Object.keys(weights).forEach(function (name) {
          if (fields[name] && fields[name].indexOf(term) >= 0) {
            best = Math.max(best, weights[name] * weight);
          }
        });
        if (best) { score += best; matched.push(term); }
      });
      if (phrase) {
        if (fields.title.indexOf(phrase) >= 0) score += 10;
        else if (fields.desc.indexOf(phrase) >= 0 || fields.body.indexOf(phrase) >= 0) score += 5;
      }
      if (boost.has(item.id)) score += 6;
      // Type intent: "رقم علاوي" wants the item that actually holds a
      // number, "الصورة اللي بيها راوتر" wants an image, etc.
      if (intent && score > 0) {
        var all = fields.title + ' ' + fields.desc + ' ' + fields.body;
        if (intent === 'phone' && /(07[3-9]\d{8}|\+964\s?7\d{9})/.test(all.replace(/\s/g, ''))) score += 9;
        else if (intent === 'code' && /(رمز|كود|code|otp)\D{0,12}\d{4,8}/.test(all)) score += 9;
        else if (intent === 'link' && (item.kind === 'link' || item.url)) score += 6;
        else if (item.kind === intent) score += 6;
      }
      // Entity awareness: a name/topic recurring across the library
      // groups its items together, direct match still first.
      if (score > 0 && entityTokens.size) {
        var titleTags = fields.title + ' ' + fields.tags;
        entityTokens.forEach(function (tok) {
          if (titleTags.indexOf(tok) >= 0) score += 3;
        });
      }
      if (item.fav && score > 0) score += 0.4;
      return { item: item, score: score, matched: matched };
    }).filter(function (row) { return row.score > 0; });

    ranked.sort(function (a, b) {
      return b.score - a.score || (b.item.created || 0) - (a.item.created || 0);
    });
    return options.limit ? ranked.slice(0, options.limit) : ranked;
  }

  /*
   * Pick the small, relevant slice that may be sent to an AI provider.
   * Follow-up questions keep the previous sources in scope even when the
   * new wording ("what else about it?") matches nothing by itself.
   */
  function selectRelevant(items, query, options) {
    options = options || {};
    var limit = options.limit || 24;
    var ranked = rankMemories(items, query, options);
    var seen = new Set();
    var picked = [];
    function add(item) {
      if (item && !seen.has(item.id) && picked.length < limit) {
        seen.add(item.id);
        picked.push(item);
      }
    }
    ranked.forEach(function (row) { add(row.item); });
    (options.boostIds || []).forEach(function (id) {
      add((items || []).find(function (item) { return item.id === id; }));
    });
    if (!picked.length && options.recentFallback) {
      (items || []).slice()
        .sort(function (a, b) { return (b.created || 0) - (a.created || 0); })
        .slice(0, Math.min(12, limit))
        .forEach(add);
    }
    return picked;
  }

  /* ---------------- relationships ---------------- */

  function relatedMemories(item, items, options) {
    options = options || {};
    if (!item) return [];
    var myTags = new Set((item.tags || []).map(normalizeText).filter(Boolean));
    var myWords = new Set(tokenize((item.title || '') + ' ' + (item.desc || '')));
    var myDomain = domainOf(item.url);
    var accepted = new Set(item.related || []);
    var rejected = new Set(item.relatedRejected || []);
    // Rare shared title/tag tokens usually mean same person or topic.
    var entities = extractEntities(items || []);
    var entityById = new Map();
    entities.forEach(function (e) {
      if (e.count > 4) return;
      e.ids.forEach(function (id) {
        if (!entityById.has(id)) entityById.set(id, []);
        entityById.get(id).push(e);
      });
    });
    var myEntities = new Set((entityById.get(item.id) || []).map(function (e) { return e.token; }));

    return (items || []).filter(function (other) {
      return other.id !== item.id && !rejected.has(other.id);
    }).map(function (other) {
      var score = 0;
      var reasons = [];
      (other.tags || []).forEach(function (tag) {
        if (myTags.has(normalizeText(tag))) { score += 3; reasons.push('tag'); }
      });
      if (item.col && other.col && normalizeText(item.col) === normalizeText(other.col)) {
        score += 2; reasons.push('collection');
      }
      if (item.category && other.category && item.category === other.category) {
        score += 1.5; reasons.push('category');
      }
      if (myDomain && myDomain === domainOf(other.url)) {
        score += 3; reasons.push('domain');
      }
      var sharedEntity = (entityById.get(other.id) || [])
        .find(function (e) { return myEntities.has(e.token); });
      if (sharedEntity) { score += 4; reasons.push('entity'); }
      if (item.kind && item.kind === other.kind && score > 0) score += 0.5;
      var shared = 0;
      tokenize((other.title || '') + ' ' + (other.desc || '')).forEach(function (word) {
        if (word.length > 3 && myWords.has(word)) shared++;
      });
      if (shared) { score += Math.min(4, shared * 1.2); reasons.push('words'); }
      var days = Math.abs((item.created || 0) - (other.created || 0)) / 86400000;
      if (days <= 2 && score > 0) { score += 0.5; reasons.push('time'); }
      if (accepted.has(other.id)) { score += 100; reasons.push('accepted'); }
      return { item: other, score: score, reasons: Array.from(new Set(reasons)),
        entity: sharedEntity ? sharedEntity.label : '' };
    }).filter(function (row) { return row.score >= (options.minScore || 3); })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, options.limit || 6);
  }


  /* ---------------- local intelligence (no AI, nothing leaves device) ---------------- */

  var GENERIC = new Set(('صوره صورة فيديو رابط رقم هاتف ملاحظه ملاحظة ملف صوت نص موقع تطبيق حساب كلمه كلمة مرور ' +
    'the and for with from this that photo image video link note file number phone').split(' ').map(normalizeText));

  // Tokens that look like a person/topic: appear in titles/tags of 2+ items,
  // are not generic kind words. Returns [{token,label,count,ids}] by count.
  function extractEntities(items) {
    var map = new Map();
    (items || []).forEach(function (item) {
      var seen = new Set();
      var raw = String(item.title || '') + ' ' + (item.tags || []).join(' ');
      raw.split(/[^\p{L}\p{N}]+/u).forEach(function (word) {
        var tok = stem(normalizeText(word));
        if (tok.length < 3 || GENERIC.has(tok) || /^\d+$/.test(tok) || seen.has(tok)) return;
        seen.add(tok);
        var e = map.get(tok) || { token: tok, label: word, count: 0, ids: [] };
        e.count++; e.ids.push(item.id);
        map.set(tok, e);
      });
    });
    return Array.from(map.values())
      .filter(function (e) { return e.count >= 2; })
      .sort(function (a, b) { return b.count - a.count || a.token.localeCompare(b.token); });
  }

  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  /*
   * One quiet memory to resurface on home, or null. Deterministic per day
   * (same pick all day, rotates tomorrow), never the dismissed item that
   * day, and nothing when the library is too small to mean anything.
   * options: {now, dismissed:'YYYY-M-D:id', opened:{id:ts}}
   */
  function pickResurface(items, options) {
    options = options || {};
    var list = (items || []).filter(function (i) { return i && i.created; });
    if (list.length < 3) return null;
    var now = options.now || Date.now();
    var today = dayKey(now);
    var dismissedId = '';
    if (options.dismissed && options.dismissed.indexOf(today + ':') === 0) {
      dismissedId = options.dismissed.slice(today.length + 1);
    }
    var opened = options.opened || {};
    var day = 86400000;
    var dNow = new Date(now);
    var pools = {
      onthisday: list.filter(function (i) {
        var d = new Date(i.created);
        return now - i.created >= 28 * day && d.getDate() === dNow.getDate();
      }),
      favorite: list.filter(function (i) { return i.fav && now - i.created >= 14 * day; }),
      recent: list.filter(function (i) {
        var age = now - i.created;
        return age >= 2 * day && age <= 10 * day && !opened[i.id];
      }),
      memory: list.filter(function (i) { return now - i.created >= 30 * day; })
    };
    // Rotate which kind of memory leads, by day of year.
    var order = ['onthisday', 'favorite', 'recent', 'memory'];
    var start = Math.floor((now - startOfDay(new Date(dNow.getFullYear(), 0, 1).getTime())) / day) % order.length;
    for (var k = 0; k < order.length; k++) {
      var reason = order[(start + k) % order.length];
      var pool = pools[reason].filter(function (i) { return i.id !== dismissedId; });
      if (!pool.length) continue;
      // Stable pseudo-random pick for today.
      var seed = 0, key = today + reason;
      for (var c = 0; c < key.length; c++) seed = (seed * 31 + key.charCodeAt(c)) >>> 0;
      pool.sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
      return { item: pool[seed % pool.length], reason: reason };
    }
    return null;
  }

  /*
   * 2-3 contextual query chips from the actual library: a recurring
   * person/topic, a frequent tag, a kind he saves often. [] when small.
   */
  function homeSuggestions(items, lang) {
    var list = items || [];
    if (list.length < 4) return [];
    var out = [], seen = new Set();
    function push(q) {
      var key = normalizeText(q);
      if (q && !seen.has(key) && out.length < 3) { seen.add(key); out.push(q); }
    }
    var entities = extractEntities(list);
    if (entities.length) push(entities[0].label);
    var tagCount = new Map();
    list.forEach(function (i) {
      (i.tags || []).forEach(function (tag) {
        var key = normalizeText(tag);
        if (key && !GENERIC.has(key)) tagCount.set(tag, (tagCount.get(tag) || 0) + 1);
      });
    });
    var topTag = Array.from(tagCount.entries()).sort(function (a, b) { return b[1] - a[1]; })[0];
    if (topTag && topTag[1] >= 2) push(topTag[0]);
    var kindCount = {};
    list.forEach(function (i) { kindCount[i.kind] = (kindCount[i.kind] || 0) + 1; });
    var kindWords = lang === 'en'
      ? { image: 'photos', link: 'links', video: 'videos', audio: 'audio', doc: 'documents' }
      : { image: 'الصور', link: 'الروابط', video: 'الفيديوهات', audio: 'الصوتيات', doc: 'الملفات' };
    var topKind = Object.keys(kindWords)
      .filter(function (k) { return (kindCount[k] || 0) >= 3; })
      .sort(function (a, b) { return kindCount[b] - kindCount[a]; })[0];
    if (topKind) push(kindWords[topKind]);
    if (entities.length > 1) push(entities[1].label);
    return out;
  }

  /* ---------------- sorting & timeline ---------------- */

  function sortMemories(items, mode, locale) {
    var list = (items || []).slice();
    var byNew = function (a, b) { return (b.created || 0) - (a.created || 0); };
    if (mode === 'oldest') list.sort(function (a, b) { return (a.created || 0) - (b.created || 0); });
    else if (mode === 'alpha') list.sort(function (a, b) {
      return String(a.title || '').localeCompare(String(b.title || ''), locale || undefined, { sensitivity: 'base' }) || byNew(a, b);
    });
    else if (mode === 'type') list.sort(function (a, b) {
      return KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || byNew(a, b);
    });
    else list.sort(byNew);
    return list;
  }

  function startOfDay(ts) {
    var d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function timelineGroups(items, now, mode) {
    var today = startOfDay(now || Date.now());
    var groups = [
      { key: 'today', items: [] },
      { key: 'yesterday', items: [] },
      { key: 'week', items: [] },
      { key: 'month', items: [] },
      { key: 'earlier', items: [] }
    ];
    sortMemories(items, mode === 'oldest' ? 'oldest' : 'newest').forEach(function (item) {
      var day = startOfDay(item.created || 0);
      var diff = Math.round((today - day) / 86400000);
      var group = diff <= 0 ? groups[0]
        : diff === 1 ? groups[1]
        : diff <= 7 ? groups[2]
        : diff <= 31 ? groups[3]
        : groups[4];
      group.items.push(item);
    });
    var out = groups.filter(function (group) { return group.items.length; });
    return mode === 'oldest' ? out.reverse() : out;
  }

  /* ---------------- backup format ---------------- */

  function cleanString(value, max) {
    return typeof value === 'string' ? value.slice(0, max) : '';
  }

  function cleanStringArray(value, maxItems, maxLength) {
    if (!Array.isArray(value)) return [];
    return value.filter(function (v) { return typeof v === 'string' && v.trim(); })
      .slice(0, maxItems)
      .map(function (v) { return v.trim().slice(0, maxLength); });
  }

  function sanitizeItem(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var id = cleanString(raw.id, 128).trim();
    if (!id) return null;
    var kind = KINDS.indexOf(raw.kind) >= 0 ? raw.kind : 'text';
    var created = Number(raw.created);
    if (!Number.isFinite(created) || created <= 0) created = Date.now();
    var updated = Number(raw.updated);
    var reminderAt = Number(raw.reminderAt);
    var thumb = cleanString(raw.thumb, 2 * 1024 * 1024);
    if (thumb && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(thumb)) thumb = '';
    var blob = typeof raw.blob === 'string' ? raw.blob : '';
    if (blob && !/^data:[\w.+-]+\/[\w.+-]+;base64,[A-Za-z0-9+/=\s]+$/.test(blob.slice(0, 200) + blob.slice(-50))) {
      // Full-string validation happens on decode; here we only require the shape.
      if (!/^data:[\w.+-]+\/[\w.+-]+;base64,/.test(blob)) blob = '';
    }
    var item = {
      id: id,
      kind: kind,
      title: cleanString(raw.title, 300) || 'Untitled',
      desc: cleanString(raw.desc, 5000),
      text: cleanString(raw.text, 100000),
      url: safeHttpUrl(raw.url),
      tags: cleanStringArray(raw.tags, 30, 80),
      col: cleanString(raw.col, 120),
      category: cleanString(raw.category, 80),
      fav: raw.fav ? 1 : 0,
      status: ['new', 'busy', 'ok', 'failed'].indexOf(raw.status) >= 0 ? raw.status : 'ok',
      hash: cleanString(raw.hash, 160),
      legacyHash: cleanString(raw.legacyHash, 160),
      err: cleanString(raw.err, 500),
      created: created,
      updated: Number.isFinite(updated) && updated > 0 ? updated : created,
      fname: cleanString(raw.fname, 300),
      mime: cleanString(raw.mime, 120),
      thumb: thumb,
      ocr: cleanString(raw.ocr, 50000),
      transcript: cleanString(raw.transcript, 50000),
      summary: cleanString(raw.summary, 5000),
      related: cleanStringArray(raw.related, 50, 128),
      relatedRejected: cleanStringArray(raw.relatedRejected, 50, 128)
    };
    if (Number.isFinite(reminderAt) && reminderAt > 0) item.reminderAt = reminderAt;
    if (blob) item.blob = blob;
    if (item.status === 'busy') item.status = 'new';
    return item;
  }

  /*
   * Validate a parsed backup before anything is written. Accepts the new
   * versioned v3 format and the legacy v2 export ({app:'recall',v:2,items}).
   */
  function validateBackup(data) {
    var result = {
      ok: false, version: 0, items: [], collections: [], settings: null,
      invalid: 0, error: ''
    };
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      result.error = 'not-an-object';
      return result;
    }
    var isV3 = data.format === 'recall-backup' && Number(data.version) === 3;
    var isV2 = data.app === 'recall' && Number(data.v || 2) === 2;
    if (!isV3 && !isV2) {
      result.error = 'unknown-format';
      return result;
    }
    if (!Array.isArray(data.items)) {
      result.error = 'items-missing';
      return result;
    }
    if (data.items.length > 20000) {
      result.error = 'too-many-items';
      return result;
    }
    result.version = isV3 ? 3 : 2;
    var seenIds = new Set();
    data.items.forEach(function (raw) {
      var item = sanitizeItem(raw);
      if (!item || seenIds.has(item.id)) { result.invalid++; return; }
      seenIds.add(item.id);
      result.items.push(item);
    });
    if (Array.isArray(data.collections)) {
      result.collections = cleanStringArray(
        data.collections.map(function (c) { return typeof c === 'string' ? c : (c && c.name); }),
        200, 120
      );
    }
    if (isV3 && data.settings && typeof data.settings === 'object') {
      // Only non-secret preferences travel in a backup. Never restore a key.
      var s = data.settings;
      result.settings = {
        lang: s.lang === 'en' ? 'en' : 'ar',
        theme: ['auto', 'dark', 'light'].indexOf(s.theme) >= 0 ? s.theme : 'auto',
        speak: s.speak ? 1 : 0,
        name: cleanString(s.name, 80),
        voice: cleanString(s.voice, 120),
        backupEveryDays: [0, 7, 14, 30].indexOf(Number(s.backupEveryDays)) >= 0 ? Number(s.backupEveryDays) : 0
      };
    }
    result.ok = true;
    return result;
  }

  function createBackup(payload) {
    payload = payload || {};
    return {
      format: 'recall-backup',
      version: 3,
      app: 'recall',
      exportedAt: new Date(payload.exportedAt || Date.now()).toISOString(),
      itemCount: (payload.items || []).length,
      collections: payload.collections || [],
      settings: payload.settings || null,
      items: payload.items || []
    };
  }

  var api = {
    KINDS: KINDS,
    normalizeText: normalizeText,
    tokenize: tokenize,
    stem: stem,
    safeHttpUrl: safeHttpUrl,
    domainOf: domainOf,
    Sha256: Sha256,
    sha256Hex: sha256Hex,
    hashBlob: hashBlob,
    hashText: hashText,
    rankMemories: rankMemories,
    parseIntent: parseIntent,
    selectRelevant: selectRelevant,
    relatedMemories: relatedMemories,
    extractEntities: extractEntities,
    pickResurface: pickResurface,
    homeSuggestions: homeSuggestions,
    sortMemories: sortMemories,
    timelineGroups: timelineGroups,
    sanitizeItem: sanitizeItem,
    validateBackup: validateBackup,
    createBackup: createBackup
  };

  root.RecallCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
