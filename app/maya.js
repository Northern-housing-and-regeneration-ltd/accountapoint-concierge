/* Maya: the assistant on every public page, and in the portal. Served by the site-chat function through our gateway;
   no key or prompt lives in the browser. She answers from this site's own content and can hand a visitor to the team. */
(function () {
  'use strict';
  var BASE = window.AP_MAYA_BASE || '/api/';
  var SLUG = 'accountapoint';
  var INBOX = 'info@accountapoint-ai.com';
  /* One reference per browser tab, so a partner click or payment can be tied to the chat that led to it. */
  function getRef() { try { return sessionStorage.getItem('maya-ref') || ''; } catch (e) { return ''; } }
  function setRef(r) { try { if (/^[a-f0-9-]{36}$/.test(r || '')) sessionStorage.setItem('maya-ref', r); } catch (e) {} }
  /* Buttons the concierge adds under a reply: a partner (with its commission notice), Pay now, apply, book or email. */
  function safeUrl(u) { return typeof u === 'string' && (/^\/(?!\/)/.test(u) || /^https:\/\//.test(u) || /^mailto:/.test(u)); }
  function actionsRow(logEl, actions) {
    if (!actions || !actions.length) return;
    var row = document.createElement('div'); row.className = 'msg-actions';
    row.style.cssText = 'align-self:flex-start;display:flex;flex-direction:column;gap:6px;align-items:flex-start;margin:2px 0 6px';
    actions.forEach(function (a) {
      if (!a || !safeUrl(a.url) || !a.label) return;
      var l = document.createElement('a'); l.href = a.url; l.textContent = a.label; l.className = 'btn btn-p btn-sm';
      if (a.type === 'partner') { l.rel = 'sponsored noopener'; l.target = '_blank'; }
      row.appendChild(l);
      if (a.disclosure) { var p = document.createElement('small'); p.textContent = a.disclosure; p.style.cssText = 'opacity:.75;font-size:12px'; row.appendChild(p); }
    });
    if (row.childNodes.length) { logEl.appendChild(row); logEl.scrollTop = logEl.scrollHeight; }
  }

  function chatReply(turns) {
    var ctl = new AbortController(); var timer = setTimeout(function () { ctl.abort(); }, 30000);
    return fetch(BASE + 'maya/chat', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site_slug: SLUG, ref: getRef(), messages: turns.slice(-10) }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok || !j.text) throw { code: j.error || 'upstream' }; return j; }); })
      .finally(function () { clearTimeout(timer); });
  }

  /* Streams the reply as server-sent events: onDelta gets each piece, resolves with the final {text, sources, handoff}.
     A non-stream answer (older deploy, or a JSON error) falls back to the plain reply path. */
  /* cancelling a reader returns a promise that rejects when the stream has already errored; that rejection is consumed here */
  function release(rd) { try { Promise.resolve(rd.cancel()).catch(function () {}); } catch (e) {} }
  function chatStream(turns, onDelta) {
    var ctl = new AbortController(); var timer = setTimeout(function () { ctl.abort(); }, 45000);
    return fetch(BASE + 'maya/chat', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site_slug: SLUG, ref: getRef(), stream: true, messages: turns.slice(-10) }) })
      .then(function (r) {
        var type = (r.headers && r.headers.get && r.headers.get('content-type')) || '';
        if (!r.ok || type.indexOf('text/event-stream') < 0 || !r.body || !r.body.getReader) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            if (j.ok && j.text) { onDelta(j.text); return j; }
            /* an older deploy that rejects the stream request is retried once as a plain reply; a refusal that is final (rate limit, origin, not switched on) is not */
            if (!r.ok && r.status !== 429 && ['origin', 'unknown_site', 'not_configured', 'rate', 'daily'].indexOf(j.error) < 0) return chatReply(turns).then(function (k) { onDelta(k.text); return k; });
            throw { code: j.error || 'upstream' };
          });
        }
        var rd = r.body.getReader(), dec = new TextDecoder(), buf = '', text = '', fin = null;
        function pump() {
          return rd.read().then(function (s) {
            if (s.done) { if (!fin) throw { code: 'upstream' }; return fin; }
            buf = (buf + dec.decode(s.value, { stream: true })).replace(/\r\n/g, '\n');
            var parts = buf.split('\n\n'); buf = parts.pop();
            for (var i = 0; i < parts.length && !fin; i++) {   /* events after done are ignored */
              var blk = parts[i];
              if (blk.indexOf('data: ') !== 0) continue;
              var ev; try { ev = JSON.parse(blk.slice(6)); } catch (e) { continue; }
              if (ev.error) throw { code: ev.error };
              if (ev.delta) { text += ev.delta; onDelta(text); }
              if (ev.done) fin = { text: text, sources: ev.sources, handoff: ev.handoff };
            }
            if (fin) { release(rd); return fin; }   /* the done event ends the answer; do not wait for the connection to close */
            return pump();
          });
        }
        return pump().catch(function (e) { release(rd); ctl.abort(); throw e; });   /* any failure releases the connection */
      })
      .finally(function () { clearTimeout(timer); });
  }
  /* Voice: the server speaks the reply in Maya's voice; one clip plays at a time. */
  var clip = null, clipUrl = null, speakSeq = 0, speakCtl = null;
  function stopClip(btn) {
    if (clip) { try { clip.pause(); } catch (e) {} }
    if (clipUrl) { try { URL.revokeObjectURL(clipUrl); } catch (e) {} }
    if (clip && clip.btn) { delete clip.btn.dataset.playing; clip.btn.textContent = 'Listen'; }
    clip = null; clipUrl = null;
  }
  function speak(text, btn) {
    if (clip && clip.btn === btn) { stopClip(); return Promise.resolve(); }
    stopClip();
    if (speakCtl) speakCtl.abort();   /* a newer press supersedes any request still in flight */
    var my = ++speakSeq;
    var ctl = speakCtl = new AbortController(); var timer = setTimeout(function () { ctl.abort(); }, 20000);
    if (btn.recoverTimer) clearTimeout(btn.recoverTimer);
    btn.disabled = true; btn.textContent = '…';
    return fetch(BASE + 'maya/chat', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site_slug: SLUG, speak: text }) })
      .then(function (r) { if (!r.ok) throw 0; return r.blob(); })
      .then(function (b) {
        if (my !== speakSeq) throw 0;
        clipUrl = URL.createObjectURL(b);
        var a = new Audio(clipUrl); a.btn = btn; clip = a;
        btn.dataset.playing = '1'; btn.textContent = 'Stop';
        a.onended = function () { if (clip === a) stopClip(); };
        /* playback start is bounded too: a play() that never settles counts as a failure */
        return Promise.race([a.play(), new Promise(function (_, rej) { setTimeout(function () { rej(0); }, 8000); })]);
      })
      .catch(function () {
        if (my === speakSeq) { stopClip(); btn.textContent = 'Voice unavailable'; btn.recoverTimer = setTimeout(function () { if (my === speakSeq) btn.textContent = 'Listen'; }, 2500); }
        else { btn.textContent = 'Listen'; }   /* superseded: leave the newer clip alone */
      })
      .then(function () { clearTimeout(timer); btn.disabled = false; });
  }
  /* Memory across visits lives only in this browser (30 days) and is sent only as the context of the next question. */
  var MEM_KEY = 'maya:' + SLUG + ':v1', MEM_DAYS = 30;
  var memory = {
    load: function () { try { var m = JSON.parse(localStorage.getItem(MEM_KEY) || 'null'); if (m && m.turns && m.turns.length && Date.now() - m.t < MEM_DAYS * 864e5) return m.turns.slice(-10); } catch (e) {} return []; },
    save: function (turns) { try { localStorage.setItem(MEM_KEY, JSON.stringify({ t: Date.now(), turns: turns.slice(-10) })); } catch (e) {} },
    clear: function () { try { localStorage.removeItem(MEM_KEY); } catch (e) {} }
  };
  function aiErr(e) {
    var c = e && e.code;
    if (c === 'not_configured' || c === 'unknown_site' || c === 'origin') return 'Maya is not switched on for this view. Email ' + INBOX + ' and a person will answer.';
    if (c === 'slow_down' || c === 'daily_cap' || c === 'rate_limited') return 'Lots of questions at once. Give it a minute and try again.';
    return 'That did not go through. Try again, or email ' + INBOX + '.';
  }
  function sendToTeam(f) {
    var ctl = new AbortController(); var timer = setTimeout(function () { ctl.abort(); }, 10000);
    return fetch(BASE + 'capture', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site_slug: SLUG, source: 'site:' + SLUG + ':chat-handoff', name: f.name, email: f.email, phone: '', organisation: '', message: f.message, website: f.website || '', company_website: '', consent: true, page: location.pathname }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return r.ok && j.ok; }); })
      .catch(function () { return false; })
      .then(function (ok) { clearTimeout(timer); return ok; });
  }

  /* Keeps the visitor's first question and the latest turns inside site-capture's 4,000-character message limit, and says when turns were dropped. */
  function buildTranscript(turns, limit) {
    limit = limit || 3800;
    var last = turns.length - 1, lastUser = -1;
    for (var k = last; k >= 0; k--) if (turns[k].role === 'user') { lastUser = k; break; }
    function keep(n) { return n === 0 || n === last || n === lastUser; }
    function cut(t, n) { var s = String(t.content); return (t.role === 'user' ? 'Visitor: ' : 'Maya: ') + (s.length > n ? s.slice(0, n) + ' [cut]' : s); }
    var items = turns.map(function (t, n) { return { n: n, t: t, max: t.role === 'user' ? 800 : 600 }; });
    function render() { return items.map(function (x) { return cut(x.t, x.max); }); }
    var dropped = false;
    /* oldest middle turns go first; the first question, the latest question and the final reply always stay */
    while (render().join('\n').length > limit) {
      var idx = -1; for (var m = 0; m < items.length; m++) if (!keep(items[m].n)) { idx = m; break; }
      if (idx < 0) break;
      items.splice(idx, 1); dropped = true;
    }
    /* what is left is only protected turns: share the room between them */
    if (render().join('\n').length > limit) { var share = Math.max(60, Math.floor((limit - 60) / items.length) - 12); items.forEach(function (x) { x.max = Math.min(x.max, share); }); }
    var lines = render();
    if (dropped) lines.splice(1, 0, '[earlier turns omitted]');
    return lines.join('\n');
  }

  function makeChat(logEl, inputEl, btnEl) {
    var turns = [];
    function bubble(t, c) { var d = document.createElement('div'); d.className = 'msg ' + c; d.textContent = t; logEl.appendChild(d); logEl.scrollTop = logEl.scrollHeight; return d; }
    function sourcesRow(src) {
      if (!src || !src.length) return;
      var r = document.createElement('div'); r.className = 'msg-src';
      r.style.cssText = 'align-self:flex-start;font-size:12px;opacity:.8;display:flex;gap:6px;flex-wrap:wrap';
      r.appendChild(document.createTextNode('From this site: '));
      src.forEach(function (x) { var sp = document.createElement('span'); sp.className = 'src-chip'; sp.textContent = x.title; sp.style.cssText = 'border:1px solid currentColor;border-radius:100px;padding:2px 8px'; r.appendChild(sp); });
      logEl.appendChild(r);
    }
    function handoffForm() {
      var f = document.createElement('form'); f.className = 'msg a handoff'; f.style.cssText = 'display:grid;gap:8px';
      f.innerHTML = '<span>Want a person to pick this up? Leave your details and the team will reply.</span>' +
        '<input name="name" placeholder="Your name" autocomplete="name" required>' +
        '<input name="email" type="email" placeholder="you@company.co.uk" autocomplete="email" required>' +
        '<input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" data-s="position:absolute;left:-9999px">' +
        '<label data-s="font-size:12.5px"><input type="checkbox" name="ok" required> I am happy for Accountapoint to contact me about this.</label>' +
        '<button type="submit" class="btn btn-sig">Send to the team</button>';
      applyS(f);
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var d = new FormData(f); if (d.get('website')) return;
        var btn = f.querySelector('button'); btn.disabled = true;
        var transcript = buildTranscript(turns);
        sendToTeam({ name: String(d.get('name')), email: String(d.get('email')), message: transcript, website: String(d.get('website') || '') }).then(function (ok) {
          if (ok) { f.textContent = 'Thanks. The team has your question and will reply by email.'; return; }
          btn.disabled = false;
          var err = f.querySelector('.handoff-err');
          if (!err) { err = document.createElement('a'); err.className = 'handoff-err'; err.target = '_blank'; err.rel = 'noopener'; f.appendChild(err); }
          err.textContent = 'That did not send. Try again, or tap here to email it instead.';
          err.href = 'mailto:' + INBOX + '?subject=' + encodeURIComponent('Question from the website') + '&body=' + encodeURIComponent(buildTranscript(turns, 1300));
        });
      });
      logEl.appendChild(f); logEl.scrollTop = logEl.scrollHeight;
    }
    function ask(text) {
      if (btnEl.disabled) return Promise.resolve();
      var q = String(text || inputEl.value || '').trim(); if (!q) return Promise.resolve();
      dismissWelcome();   /* a new question starts a new conversation; the restore offer is withdrawn */
      bubble(q, 'u'); inputEl.value = ''; btnEl.disabled = true;
      var th = document.createElement('div'); th.className = 'msg a'; th.innerHTML = '<span class="dots"><span></span><span></span><span></span></span>';
      logEl.appendChild(th); logEl.scrollTop = logEl.scrollHeight;
      turns.push({ role: 'user', content: q });
      return chatStream(turns, function (t) { th.textContent = t; logEl.scrollTop = logEl.scrollHeight; }).then(function (j) {
        th.textContent = j.text; turns.push({ role: 'assistant', content: j.text }); memory.save(turns);
        setRef(j.ref); actionsRow(logEl, j.actions);
        sourcesRow(j.sources); if (j.handoff) handoffForm();
      }).catch(function (e) { turns.pop(); th.textContent = aiErr(e); })
        .then(function () { btnEl.disabled = false; if (inputEl.focus) inputEl.focus(); });
    }
    function listenButton(text) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'msg-listen'; b.textContent = 'Listen';
      b.setAttribute('aria-label', 'Listen to this reply');
      b.style.cssText = 'align-self:flex-start;font-size:12px;border:1px solid currentColor;border-radius:100px;background:none;color:inherit;padding:2px 10px;cursor:pointer;opacity:.8';
      b.addEventListener('click', function () { speak(text, b); });
      logEl.appendChild(b);
    }
    /* A returning visitor picks up where they left off, or starts fresh. */
    var welcome = null;
    function dismissWelcome() { if (welcome && welcome.remove) welcome.remove(); welcome = null; }
    function restore() {
      var prev = memory.load(); if (!prev.length) return;
      var r = document.createElement('div'); r.className = 'msg a welcome-back';
      r.appendChild(document.createTextNode('Welcome back. We were talking about: "' + String(prev[prev.length - 2] ? prev[prev.length - 2].content : prev[0].content).slice(0, 80) + '". '));
      var go = document.createElement('button'); go.type = 'button'; go.textContent = 'Pick up'; go.style.cssText = 'margin-right:6px';
      var fresh = document.createElement('button'); fresh.type = 'button'; fresh.textContent = 'Start fresh';
      go.addEventListener('click', function () { if (turns.length || btnEl.disabled) return; turns = prev.slice(); prev.forEach(function (t) { bubble(t.content, t.role === 'user' ? 'u' : 'a'); }); dismissWelcome(); });
      fresh.addEventListener('click', function () { memory.clear(); dismissWelcome(); });
      r.appendChild(go); r.appendChild(fresh); logEl.appendChild(r); welcome = r;
    }
    restore();
    btnEl.addEventListener('click', function () { ask(); });
    inputEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') ask(); });
    return { ask: ask };
  }

  /* innerHTML cannot carry style attributes under style-src 'self'; markup uses data-s and this applies it through the CSSOM */
  function applyS(root) { if (!root || !root.querySelectorAll) return; var n = root.querySelectorAll('[data-s]'); for (var i = 0; i < n.length; i++) n[i].style.cssText = n[i].getAttribute('data-s'); }

  function mountLauncher() {
    var open = document.createElement('button'); open.id = 'maya-open'; open.type = 'button'; open.textContent = 'Ask Maya'; open.setAttribute('aria-expanded', 'false'); open.setAttribute('aria-controls', 'maya');
    open.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:60;padding:12px 18px;border-radius:100px;border:0;background:var(--accent,#0b5);color:var(--accent-ink,#fff);font:600 14px var(--sans,system-ui);cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25)';
    var box = document.createElement('div'); box.id = 'maya'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Chat with Maya');
    box.style.cssText = 'position:fixed;right:16px;bottom:70px;z-index:61;width:min(380px,calc(100vw - 32px));max-height:min(560px,calc(100vh - 100px));display:flex;flex-direction:column;border:1px solid var(--rule,#ccc);border-radius:14px;background:var(--surface,#fff);color:var(--ink,#111);overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.3)';
    box.innerHTML = '<div data-s="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid var(--rule,#ccc)"><strong>Maya</strong><button type="button" id="maya-x" aria-label="Close chat" data-s="border:0;background:none;color:inherit;font-size:20px;cursor:pointer">×</button></div>' +
      '<div class="chat-log" id="maya-log" role="log" aria-live="polite" data-s="height:auto;flex:1;min-height:200px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding:14px"><div class="msg a">Hi, I am Maya. Ask me about Accountapoint and I will answer from this site. I can pass you to the team too.</div></div>' +
      '<div class="suggest" id="maya-sugg" data-s="display:flex;gap:6px;flex-wrap:wrap;padding:0 14px 12px"><button type="button">What does Accountapoint do?</button><button type="button">How does the reseller programme pay?</button><button type="button">What does payroll cost?</button></div>' +
      '<div class="chat-in" data-s="display:flex;gap:8px;padding:10px;border-top:1px solid var(--rule,#ccc)"><input id="maya-q" placeholder="Ask a question" maxlength="800" aria-label="Your question" data-s="flex:1;min-width:0"><button type="button" id="maya-go" class="btn btn-sig">Send</button></div>';
    applyS(box);
    document.body.appendChild(open); document.body.appendChild(box);
    var q = function (s) { return box.querySelector(s); };
    var maya = makeChat(q('#maya-log'), q('#maya-q'), q('#maya-go'));
    /* inline display:flex beats the hidden attribute on pages without a [hidden] rule, so visibility is set explicitly */
    function show(on) { box.hidden = !on; box.style.display = on ? 'flex' : 'none'; open.setAttribute('aria-expanded', on ? 'true' : 'false'); }
    show(false);
    open.addEventListener('click', function () { show(box.hidden); if (!box.hidden) q('#maya-q').focus(); });
    q('#maya-x').addEventListener('click', function () { show(false); open.focus(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) { show(false); open.focus(); } });
    q('#maya-sugg').addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('button') : null; if (b) { maya.ask(b.textContent); q('#maya-sugg').hidden = true; } });
    return { open: open, box: box, maya: maya };
  }

  var api = { buildTranscript: buildTranscript, makeChat: makeChat, chatReply: chatReply, chatStream: chatStream, speak: speak, memory: memory, aiErr: aiErr, mountLauncher: mountLauncher };
  window.Maya = api;
  /* the portal mounts its own panel with makeChat; every other page gets the launcher */
  if (!document.getElementById('log')) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountLauncher); else mountLauncher(); }
})();
