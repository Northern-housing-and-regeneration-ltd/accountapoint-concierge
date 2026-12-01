/* send-feedback.js — one standard for every "email me a link / code" control (FL-5139).
 * CANONICAL COPY: _web/_shared/send-feedback.js. Byte-identical copies ship in each deploy folder
 * (_web/accountapoint-azure-swa/js/, _web/partner-portal-cf/) because each site deploys on its own;
 * _ops/scripts/test/send-feedback.test.mjs fails when a copy drifts. The family-os repo carries the same file.
 *
 * After a send the form is replaced by a panel: "We've sent a link to j***@domain.co.uk. It's valid for N minutes.
 * Check spam/junk if it's not there in a minute. Only the newest email works." with a Resend button that stays disabled
 * behind a visible countdown (60 s, then 120 s, then 240 s, then the hour cap) and "Use a different email".
 * The button is disabled with a spinner while a request is in flight and a second press does nothing (in-flight guard).
 * A server 429 is shown as "You can request another in 42 s" (retry_after_s in the body, or the Retry-After header).
 * The same ladder runs on the server (decide() below is the shared rule), so the countdown and the server agree.
 * No address is ever logged; the panel shows it masked. Plain ES5, no dependencies, CSP-safe (no inline styles or script).
 */
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.SendFeedback = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // The resend ladder (seconds to wait after the 1st, 2nd, 3rd send) and the hourly cap. Server and browser use the same numbers.
  var LADDER_S = [60, 120, 240], CAP = 3, WINDOW_S = 3600;
  var EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,24}$/;

  // decide(sentAtMs, nowMs) -> { ok: true } | { ok: false, retryAfterS }. sentAtMs: times of earlier sends to this address from this caller.
  function decide(sentAtMs, nowMs) {
    var now = typeof nowMs === 'number' ? nowMs : Date.now(), win = WINDOW_S * 1000;
    var recent = (sentAtMs || []).filter(function (t) { return typeof t === 'number' && isFinite(t) && t <= now && now - t < win; }).sort(function (a, b) { return a - b; });
    if (recent.length >= CAP) return { ok: false, retryAfterS: Math.max(1, Math.ceil((recent[0] + win - now) / 1000)) };
    if (!recent.length) return { ok: true };
    var gap = LADDER_S[Math.min(recent.length - 1, LADDER_S.length - 1)] * 1000, wait = recent[recent.length - 1] + gap - now;
    return wait > 0 ? { ok: false, retryAfterS: Math.ceil(wait / 1000) } : { ok: true };
  }
  // j***@domain.co.uk: the first character of the local part, then ***, then the whole domain (so the person can tell which inbox).
  function maskEmail(email) {
    var e = String(email || '').trim(), at = e.lastIndexOf('@');
    if (at < 1) return '***';
    return e.charAt(0) + '***@' + e.slice(at + 1);
  }
  function formatWait(s) {
    s = Math.max(0, Math.ceil(Number(s) || 0));
    if (s <= 120) return s + ' s';
    var m = Math.ceil(s / 60); return m + ' min';
  }
  // Seconds from a 429: body.retry_after_s first, then a numeric Retry-After header; null when neither says.
  function retryAfterOf(body, headerValue) {
    var b = body && Number(body.retry_after_s);
    if (isFinite(b) && b > 0) return Math.ceil(b);
    var h = Number(headerValue);
    return isFinite(h) && h > 0 ? Math.ceil(h) : null;
  }

  // What this page has sent, keyed by scope + address: send times, and a "not before" set by a server 429. Memory only, never browser
  // storage (nothing about the address is kept once the page closes); after a reload the server's own cooldown answers with its 429 and seconds.
  function memory(scope) {
    var mem = {};
    var key = function (email) { return scope + ':' + String(email || '').trim().toLowerCase(); };
    return {
      get: function (email) { return (mem[key(email)] || []).slice(); },
      add: function (email, t) { var list = this.get(email).filter(function (x) { return t - x < WINDOW_S * 1000; }); list.push(t); mem[key(email)] = list; },
      hold: function (email, until) { mem[key(email) + ':hold'] = [until]; },
      heldUntil: function (email) { var h = mem[key(email) + ':hold']; return h ? h[0] : 0; }
    };
  }

  function el(doc, tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fill(s, vars) { return String(s).replace(/\{(\w+)\}/g, function (_, k) { return vars && vars[k] != null ? String(vars[k]) : ''; }); }

  // attach(opts): wire one control.
  //   form + input      a form whose submit sends (AP forgot, AP invite, UNIO gate), or
  //   trigger + getEmail a button outside a form (AP account room, Casa magic link)
  //   send(email)       -> Promise<{ ok, status, body, retryAfter }> (status 0 = network failure). Required.
  //   kind              'link' | 'code'            what: noun shown, e.g. 'password reset link', 'sign-in link'
  //   ttlMinutes        validity shown in the panel; omit when not verified and the panel says "a limited time"       newestOnly: true when a new send voids the old one
  //   scope             storage scope, e.g. 'ap-forgot'                        panelHost: where the panel goes (default: after the form/trigger)
  //   allowDifferent    show "Use a different email" (default true)           onDifferent(): extra work when it is pressed
  //   t(s, vars)        translation hook (Casa); default fills {placeholders}  now(): clock (tests)
  //   errorEl           where errors are written (default: a status line in the panel host)
  //   neutral           the server answers an unknown address exactly like a known one: the panel says "If ... has an account"
  //   hide              extra elements hidden while the panel shows
  //   note(body)        an extra sentence from the server's answer (e.g. who the email comes from)
  //   actions           [{ label, onClick }] extra panel buttons (e.g. "Back to sign in"); each hides the panel first
  function attach(opts) {
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var now = opts.now || function () { return Date.now(); };
    var t = opts.t || fill;
    var kind = opts.kind === 'code' ? 'code' : 'link', what = opts.what || (kind === 'code' ? 'code' : 'sign-in link');
    var mem = memory(opts.scope || 'default');
    var trigger = opts.trigger || (opts.form && opts.form.querySelector('button[type=submit],button:not([type])'));
    var anchor = opts.form || trigger;
    var host = opts.panelHost || null, panel = null, errLine = opts.errorEl || null, timer = null, inFlight = false, lastEmail = '', lastBody = {}, idleLabel = trigger ? trigger.textContent : '';
    var setTimer = opts.setInterval || (typeof setInterval !== 'undefined' ? setInterval : null), clearTimer = opts.clearInterval || (typeof clearInterval !== 'undefined' ? clearInterval : null);

    function ensureErr() {
      if (errLine) return errLine;
      errLine = el(doc, 'p', 'sf-err'); errLine.setAttribute('role', 'alert'); errLine.hidden = true;
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(errLine, anchor.nextSibling);
      return errLine;
    }
    function sayErr(msg) { var e = ensureErr(); e.textContent = msg || ''; e.hidden = !msg; }
    function focusErr() { var e = ensureErr(); if (e.hidden) return; if (!e.hasAttribute || !e.hasAttribute('tabindex')) e.setAttribute('tabindex', '-1'); try { e.focus(); } catch (x) { /* not focusable */ } }
    function busy(on) {
      var b = panel && !panel.hidden ? panel.querySelector('[data-resend]') : trigger;
      [trigger, panel && panel.querySelector('[data-resend]')].forEach(function (x) { if (!x) return; if (on) { x.disabled = true; x.setAttribute('aria-busy', 'true'); } else x.removeAttribute('aria-busy'); });
      if (b) { if (on) { b.classList.add('sf-busy'); b.textContent = t('Sending…'); } else { b.classList.remove('sf-busy'); } }
      if (!on && trigger) { trigger.textContent = idleLabel; trigger.disabled = false; }
    }
    function waitFor(email) {
      var d = decide(mem.get(email), now()), held = mem.heldUntil(email) - now();
      var s = d.ok ? 0 : d.retryAfterS; if (held > 0) s = Math.max(s, Math.ceil(held / 1000));
      return s;
    }
    // Screen readers: only .sf-msg (what was sent) and .sf-sr (the wait, said ONCE when it starts and once at zero) are live regions.
    // The visible countdown (.sf-wait) and the Resend label change every second, so they sit outside any live region (aria-live=off).
    var announcedWait = false, announcedZero = true;
    function announce(text) { var sr = panel && panel.querySelector('.sf-sr'); if (sr) sr.textContent = text; }
    function panelErr(text) { var e = panel && panel.querySelector('.sf-perr'); if (e) { e.textContent = text || ''; e.hidden = !text; } }
    // A failed or refused resend: say why, then restart the countdown loop so Resend never stays stuck on "Sending..." (review MED-A).
    function panelFail(text) { panelErr(text); startTimer(); if (text) announce(text); }
    function tick() {
      if (!panel) return;
      var s = waitFor(lastEmail), rb = panel.querySelector('[data-resend]'), w = panel.querySelector('.sf-wait');
      if (inFlight) return;
      if (s > 0) {
        rb.disabled = true; rb.textContent = t('Resend in {wait}', { wait: formatWait(s) }); w.textContent = t('You can request another in {wait}.', { wait: formatWait(s) }); w.hidden = false;
        if (!announcedWait) { announcedWait = true; announcedZero = false; announce(t('You can request another in {wait}.', { wait: formatWait(s) })); }
      } else {
        rb.disabled = false; rb.textContent = t('Resend {what}', { what: what }); w.textContent = ''; w.hidden = true; if (timer && clearTimer) { clearTimer(timer); timer = null; }
        if (!announcedZero) { announcedZero = true; announcedWait = false; announce(t('You can request another {what} now.', { what: what })); }
      }
    }
    function startTimer() { if (timer && clearTimer) clearTimer(timer); announcedWait = false; tick(); if (setTimer) timer = setTimer(tick, 1000); }
    function buildPanel() {
      panel = el(doc, 'div', 'sf-panel'); panel.setAttribute('tabindex', '-1'); panel.setAttribute('data-send-feedback', '');
      var msgBox = el(doc, 'div', 'sf-msg'); msgBox.setAttribute('role', 'status'); msgBox.setAttribute('aria-live', 'polite');
      var head = el(doc, 'p', 'sf-head'), facts = el(doc, 'p', 'sf-facts'), wait = el(doc, 'p', 'sf-wait'), row = el(doc, 'p', 'sf-actions');
      var sr = el(doc, 'p', 'sf-sr'); sr.setAttribute('role', 'status'); sr.setAttribute('aria-live', 'polite');
      var perr = el(doc, 'p', 'sf-err sf-perr'); perr.hidden = true; perr.setAttribute('aria-live', 'off'); // announced through .sf-sr, once
      wait.setAttribute('aria-live', 'off'); row.setAttribute('aria-live', 'off');
      msgBox.appendChild(head); msgBox.appendChild(facts);
      var rb = el(doc, 'button', 'btn sf-resend'); rb.type = 'button'; rb.setAttribute('data-resend', '');
      rb.addEventListener('click', function () { go(lastEmail, true); });
      row.appendChild(rb);
      if (opts.allowDifferent !== false) {
        var db = el(doc, 'button', 'btn g sf-different', t('Use a different email')); db.type = 'button'; db.setAttribute('data-different', '');
        db.addEventListener('click', function () { hidePanel(); if (opts.input) { opts.input.value = ''; try { opts.input.focus(); } catch (e) { /* not focusable */ } } if (opts.onDifferent) opts.onDifferent(); });
        row.appendChild(db);
      }
      (opts.actions || []).forEach(function (a) { // extra buttons, e.g. "Back to sign in"
        var xb = el(doc, 'button', 'btn g sf-extra', a.label); xb.type = 'button';
        xb.addEventListener('click', function () { hidePanel(); if (a.onClick) a.onClick(); });
        row.appendChild(xb);
      });
      panel.appendChild(msgBox); panel.appendChild(wait); panel.appendChild(perr); panel.appendChild(sr); panel.appendChild(row);
      var h = host || (anchor && anchor.parentNode); if (h) { if (host) h.appendChild(panel); else h.insertBefore(panel, anchor.nextSibling); }
      return panel;
    }
    function showPanel(email) {
      if (!panel) buildPanel();
      lastEmail = email;
      var head = panel.querySelector('.sf-head'); head.textContent = '';
      // neutral (the server answers the same for an unknown address): the panel must not claim an email went out.
      var parts = (opts.neutral ? t('If {email} has an account, we have sent a {what} to it.', { what: what, email: '\u0000' }) : t("We've sent a {what} to {email}.", { what: what, email: '\u0000' })).split('\u0000');
      head.appendChild(doc.createTextNode(parts[0])); head.appendChild(el(doc, 'b', null, maskEmail(email))); head.appendChild(doc.createTextNode(parts.slice(1).join('')));
      var bits = [];
      if (!opts.ttlMinutes) bits.push(t('It only works for a limited time, so use it soon.'));
      if (opts.ttlMinutes) bits.push(t("It's valid for {ttl}.", { ttl: opts.ttlMinutes >= 120 && opts.ttlMinutes % 60 === 0 ? (opts.ttlMinutes >= 2880 && opts.ttlMinutes % 1440 === 0 ? (opts.ttlMinutes / 1440) + ' days' : (opts.ttlMinutes / 60) + ' hours') : opts.ttlMinutes + ' minutes' }));
      if (opts.note) { var extra = ''; try { extra = opts.note(lastBody) || ''; } catch (e) { extra = ''; } if (extra) bits.push(extra); }
      bits.push(t("Check spam or junk if it's not there in a minute."));
      bits.push(opts.newestOnly === false ? t('If you get more than one, use the newest.') : t('Only the newest email works.'));
      panel.querySelector('.sf-facts').textContent = bits.join(' ');
      panelErr('');
      if (opts.form) opts.form.hidden = true; else if (trigger) trigger.hidden = true;
      if (opts.hide) opts.hide.forEach(function (x) { if (x) x.hidden = true; });
      panel.hidden = false; sayErr('');
      startTimer();
      try { panel.focus(); } catch (e) { /* not focusable */ }
    }
    function hidePanel() {
      if (timer && clearTimer) { clearTimer(timer); timer = null; }
      if (panel) panel.hidden = true;
      if (opts.form) opts.form.hidden = false; else if (trigger) trigger.hidden = false;
      if (opts.hide) opts.hide.forEach(function (x) { if (x) x.hidden = false; });
      if (trigger) { trigger.disabled = false; trigger.textContent = idleLabel; }
      sayErr('');
    }
    function currentEmail() { return String(opts.getEmail ? opts.getEmail() : (opts.input ? opts.input.value : '')).trim(); }

    // go(): the only path to send(). Returns a promise for tests. A second call while one is in flight is dropped.
    function go(emailArg, isResend) {
      if (inFlight) return Promise.resolve({ dropped: true });
      var email = String(emailArg != null ? emailArg : currentEmail()).trim();
      if (!EMAIL_RE.test(email)) { sayErr(email ? t('Enter a valid email address, like name@company.co.uk.') : t('Enter your email address first.')); if (opts.input) try { opts.input.focus(); } catch (e) { /* nothing */ } return Promise.resolve({ invalid: true }); }
      var wait = waitFor(email);
      if (wait > 0) { // already sent recently from this tab: show the panel with its countdown instead of firing again
        if (!isResend) { showPanel(email); }
        else tick();
        return Promise.resolve({ held: wait });
      }
      if (trigger && !trigger.disabled && !trigger.hidden) idleLabel = trigger.textContent; // the label may have been relabelled (language switch) since attach
      inFlight = true; sayErr(''); panelErr(''); busy(true);
      var done = function (r) {
        inFlight = false; busy(false);
        r = r || { ok: false, status: 0 };
        if (r.ok) { mem.add(email, now()); lastBody = r.body || {}; showPanel(email); return r; }
        if (r.status === 429) {
          var s = r.retryAfter || retryAfterOf(r.body, null);
          if (!s) { // no seconds from the server: never invent a wait; show its own words
            var said = (r.body && typeof r.body.error === 'string' && / /.test(r.body.error)) ? r.body.error : t('Too many requests. Please try again later.');
            if (panel && !panel.hidden) panelFail(said); else { sayErr(said); focusErr(); }
            return r;
          }
          mem.hold(email, now() + s * 1000);
          if (panel && !panel.hidden) startTimer(); else { lastEmail = email; sayErr(t('You can request another in {wait}.', { wait: formatWait(s) })); focusErr(); holdTrigger(email); }
          return r;
        }
        var msg = r.status === 0 ? t("We couldn't reach the server. Check your connection and try again.") : ((r.body && (r.body.error_text || (typeof r.body.error === 'string' && / /.test(r.body.error) ? r.body.error : '') || r.body.message)) || t("We couldn't send the email just now. Please try again in a minute."));
        if (panel && !panel.hidden) panelFail(msg); else { sayErr(msg); focusErr(); }
        return r;
      };
      var p; try { p = Promise.resolve(opts.send(email)); } catch (e) { p = Promise.reject(e); }
      return p.then(done, function () { return done({ ok: false, status: 0 }); });
    }
    // After a 429 with the form still showing: keep the main button disabled with the countdown on it.
    var heldFor = null;
    function holdTrigger(email) {
      if (!trigger) return;
      heldFor = email;
      var step = function () {
        if (heldFor !== email) return false; // released: the person typed another address
        var s = waitFor(email);
        if (s > 0) { trigger.disabled = true; trigger.textContent = t('Try again in {wait}', { wait: formatWait(s) }); return true; }
        heldFor = null; trigger.disabled = false; trigger.textContent = idleLabel; sayErr(''); return false;
      };
      if (!step()) return;
      if (setTimer) { var id = setTimer(function () { if (!step() && clearTimer) clearTimer(id); }, 1000); }
    }
    // Editing the address releases a hold that belongs to the old address (the wait is per address).
    if (opts.input && opts.input.addEventListener) opts.input.addEventListener('input', function () {
      if (heldFor && currentEmail().toLowerCase() !== heldFor.toLowerCase()) { heldFor = null; if (trigger) { trigger.disabled = false; trigger.textContent = idleLabel; } sayErr(''); }
    });

    if (opts.form) opts.form.addEventListener('submit', function (e) { e.preventDefault(); go(); });
    else if (trigger) trigger.addEventListener('click', function (e) { if (e && e.preventDefault) e.preventDefault(); go(); });
    return { go: go, showPanel: showPanel, hidePanel: hidePanel, tick: tick, panel: function () { return panel; }, inFlight: function () { return inFlight; } };
  }

  // fetchSend(url, bodyFor): the common send() for a JSON POST endpoint. Never throws; status 0 = network failure.
  function fetchSend(url, bodyFor, extra) {
    return function (email) {
      var f = (extra && extra.fetch) || (typeof fetch !== 'undefined' ? fetch : null);
      if (!f) return Promise.resolve({ ok: false, status: 0 });
      return f(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bodyFor ? bodyFor(email) : { email: email }) })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (b) {
            var ra = null; try { ra = r.headers && r.headers.get ? r.headers.get('Retry-After') : null; } catch (e) { ra = null; }
            return { ok: r.ok, status: r.status, body: b && typeof b === 'object' ? b : {}, retryAfter: retryAfterOf(b, ra) };
          });
        }, function () { return { ok: false, status: 0, body: {} }; });
    };
  }

  return { LADDER_S: LADDER_S, CAP: CAP, WINDOW_S: WINDOW_S, decide: decide, maskEmail: maskEmail, formatWait: formatWait, retryAfterOf: retryAfterOf, attach: attach, fetchSend: fetchSend };
});
