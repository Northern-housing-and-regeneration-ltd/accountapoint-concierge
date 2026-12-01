// Accountapoint document stash. Sign-up never opens a session (the API deliberately answers every sign-up the same way, with no cookie), so the photo ID and proof of address
// chosen on the application cannot be uploaded at that moment. They are kept in this browser's IndexedDB, bound to the applicant's email, and uploaded through the ordinary
// /api/upload route on the first signed-in portal load. Nothing leaves the browser until then. A record is deleted once it uploads, is refused for good, or is 7 days old.
// External file, no globals beyond ApDocStash, so the page runs under a CSP with no 'unsafe-inline' script.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.ApDocStash = m.create({ idb: root.indexedDB, now: Date.now, fetch: root.fetch ? root.fetch.bind(root) : null });
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var DB = 'ap-signup-docs', STORE = 'docs', TTL_MS = 7 * 24 * 60 * 60 * 1000;
  // Application document keys -> /api/upload kinds (see js/onboarding.js KIND and api config UPLOAD_KINDS).
  var KIND = { id: 'id', address: 'address', accounts: 'accounts', payroll: 'other' };
  var LABEL = { id: 'Photo ID', address: 'Proof of address', accounts: 'Year-end accounts', other: 'Payroll report' };
  var norm = function (e) { return String(e || '').trim().toLowerCase(); };

  function create(env) {
    var idb = env.idb, now = env.now || Date.now, doFetch = env.fetch;
    var available = function () { return !!idb && typeof idb.open === 'function'; };
    // One IndexedDB request as a promise. Any failure (private window, blocked storage, quota) resolves to a rejection the callers turn into plain words.
    function open() {
      return new Promise(function (resolve, reject) {
        var r; try { r = idb.open(DB, 1); } catch (e) { return reject(e); }
        r.onupgradeneeded = function () { try { r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); } catch (e) { /* exists */ } };
        r.onsuccess = function () { resolve(r.result); };
        r.onerror = function () { reject(r.error || new Error('indexeddb')); };
        r.onblocked = function () { reject(new Error('blocked')); };
      });
    }
    function tx(mode, fn) {
      return open().then(function (db) {
        return new Promise(function (resolve, reject) {
          var t, out;
          try { t = db.transaction(STORE, mode); out = fn(t.objectStore(STORE)); } catch (e) { try { db.close(); } catch (x) { /* closed */ } return reject(e); }
          t.oncomplete = function () { try { db.close(); } catch (x) { /* closed */ } resolve(out && 'result' in out ? out.result : undefined); };
          t.onerror = t.onabort = function () { try { db.close(); } catch (x) { /* closed */ } reject(t.error || new Error('indexeddb')); };
        });
      });
    }
    var all = function () { return tx('readonly', function (s) { return s.getAll(); }).then(function (r) { return r || []; }); };
    var del = function (id) { return tx('readwrite', function (s) { s.delete(id); }); };

    // entries: [[applicationKey, File], ...]. Replaces anything already stashed for this email. Resolves {ok, stored, reason}; never rejects.
    function save(email, entries) {
      var e = norm(email);
      if (!available()) return Promise.resolve({ ok: false, stored: 0, reason: 'unavailable' });
      if (!e || !entries || !entries.length) return Promise.resolve({ ok: true, stored: 0 });
      var t = now();
      return all().then(function (rows) {
        return tx('readwrite', function (s) {
          rows.forEach(function (r) { if (norm(r.email) === e || t - r.savedAt > TTL_MS) s.delete(r.id); });
          entries.forEach(function (p) { s.add({ email: e, kind: KIND[p[0]] || 'other', name: p[1].name, type: p[1].type || '', size: p[1].size || 0, blob: p[1], savedAt: t }); });
        });
      }).then(function () { return { ok: true, stored: entries.length }; }, function () { return { ok: false, stored: 0, reason: 'failed' }; });
    }
    // The live, unexpired records for this email, oldest first. Expired records (anyone's) are deleted on the way. Never rejects: no storage means nothing waiting.
    function list(email) {
      var e = norm(email), t = now();
      if (!available()) return Promise.resolve([]);
      return all().then(function (rows) {
        var stale = rows.filter(function (r) { return t - r.savedAt > TTL_MS; });
        var mine = rows.filter(function (r) { return t - r.savedAt <= TTL_MS && norm(r.email) === e; }).sort(function (a, b) { return a.savedAt - b.savedAt || a.id - b.id; });
        if (!stale.length) return mine;
        return tx('readwrite', function (s) { stale.forEach(function (r) { s.delete(r.id); }); }).then(function () { return mine; }, function () { return mine; });
      }).catch(function () { return []; });
    }
    function sendOne(rec) {
      var q = '/api/upload?kind=' + encodeURIComponent(rec.kind) + '&name=' + encodeURIComponent(rec.name);
      return doFetch(q, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': rec.type || 'application/octet-stream' }, body: rec.blob })
        .then(function (r) { return r.status; }, function () { return 0; });
    }
    // Uploads records one at a time through /api/upload. onProgress({done, total, name}). Resolves
    // {uploaded:[rec], failed:[rec] (worth a retry), refused:[rec] (the server will never take it), signedOut:bool}. Uploaded and refused records are deleted.
    function upload(recs, onProgress) {
      var res = { uploaded: [], failed: [], refused: [], signedOut: false }, i = 0;
      function next() {
        if (i >= recs.length || res.signedOut) { while (i < recs.length) res.failed.push(recs[i++]); return Promise.resolve(res); }
        var rec = recs[i++]; if (onProgress) onProgress({ done: i - 1, total: recs.length, name: rec.name });
        return sendOne(rec).then(function (st) {
          if (st >= 200 && st < 300) { res.uploaded.push(rec); return del(rec.id).catch(function () {}); }
          if (st === 401) { res.signedOut = true; res.failed.push(rec); return; }
          if (st === 400 || st === 413 || st === 415) { res.refused.push(rec); return del(rec.id).catch(function () {}); }
          res.failed.push(rec); // 0 (network), 403, 429, 5xx: keep it and let the person retry
        }).then(next);
      }
      return next();
    }
    return { available: available, save: save, list: list, upload: upload, remove: del, TTL_MS: TTL_MS, KIND: KIND, LABEL: LABEL };
  }
  return { create: create, KIND: KIND, LABEL: LABEL, TTL_MS: TTL_MS };
});
