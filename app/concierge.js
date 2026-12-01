// Chat widget and partner list for the Business tools page. No cookies, no trackers.
(function () {
  'use strict';
  var KEY = 'ap-concierge';
  var chat = document.querySelector('[data-chat]');
  var log = chat.querySelector('[data-log]');
  var form = chat.querySelector('[data-form]');
  var input = form.querySelector('textarea');
  var sendBtn = form.querySelector('button');
  var starters = chat.querySelector('[data-starters]');
  var greeting = log.innerHTML;
  var state = load();

  function load() {
    try {
      var s = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (s && Array.isArray(s.messages)) return s;
    } catch (e) {}
    return { messages: [], ref: null, actions: [] };
  }
  function save() {
    try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function addMessage(role, text) {
    var box = el('div', 'msg ' + (role === 'user' ? 'user' : 'bot'));
    text.split(/\n{2,}/).forEach(function (para) { box.appendChild(el('p', '', para)); });
    log.appendChild(box);
    log.scrollTop = log.scrollHeight;
    return box;
  }

  function safeUrl(u) {
    return typeof u === 'string' && (/^\/(?!\/)/.test(u) || /^https:\/\//.test(u) || /^mailto:/.test(u));
  }

  function addActions(box, actions) {
    if (!actions || !actions.length) return;
    var row = el('div', 'actions');
    actions.forEach(function (a) {
      if (!safeUrl(a.url)) return;
      var link = el('a', 'btn-small', a.label);
      link.href = a.url;
      if (a.type === 'partner') { link.rel = 'sponsored noopener'; link.target = '_blank'; }
      row.appendChild(link);
      if (a.disclosure) row.appendChild(el('p', 'small', a.disclosure));
    });
    box.appendChild(row);
  }

  function render() {
    log.innerHTML = greeting;
    state.messages.forEach(function (m, i) {
      var box = addMessage(m.role, m.content);
      if (m.role === 'assistant' && state.actions[i]) addActions(box, state.actions[i]);
    });
    starters.hidden = state.messages.length > 0;
  }

  function send(text) {
    text = text.trim();
    if (!text) return;
    state.messages.push({ role: 'user', content: text });
    addMessage('user', text);
    starters.hidden = true;
    input.value = '';
    sendBtn.disabled = true;
    var waiting = addMessage('assistant', 'Thinking…');
    waiting.classList.add('waiting');

    fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: state.messages, ref: state.ref }),
    })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (j) {
        waiting.remove();
        if (!j.ok) {
          state.messages.pop();
          addMessage('assistant', j.message || 'Sorry, something went wrong. Please try again, or email info@accountapoint-ai.com.');
          return;
        }
        state.ref = j.ref;
        state.messages.push({ role: 'assistant', content: j.reply });
        state.actions[state.messages.length - 1] = j.actions || [];
        addActions(addMessage('assistant', j.reply), j.actions);
        save();
      })
      .catch(function () {
        waiting.remove();
        state.messages.pop();
        addMessage('assistant', 'Sorry, I could not connect. Please try again.');
      })
      .finally(function () { sendBtn.disabled = false; input.focus(); });
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); }
  });
  starters.addEventListener('click', function (e) {
    if (e.target.tagName === 'BUTTON') send(e.target.textContent);
  });
  chat.querySelector('[data-reset]').addEventListener('click', function () {
    state = { messages: [], ref: null, actions: [] };
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    render();
  });
  render();

  // Pay buttons: services that can be paid for online get a "Pay now" link next to Apply.
  fetch('/api/products')
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      (j && j.products || []).forEach(function (p) {
        var card = document.querySelector('[data-product="' + p.key + '"]');
        if (!card) return;
        var a = el('a', 'btn-small', 'Pay now');
        a.href = p.href + (state.ref ? '?ref=' + encodeURIComponent(state.ref) : '');
        card.appendChild(a);
      });
    })
    .catch(function () {});

  if (/[?&]paid=/.test(location.search)) {
    addMessage('assistant', 'Thank you, your payment has gone through. You will get a receipt by email, and the team will be in touch about next steps.');
  }

  // Partner offers: only partners whose links are live are returned.
  var grid = document.querySelector('[data-partners]');
  var NAMES = { insurance: 'Insurance', banking: 'Banking', software: 'Accounting software', funding: 'Funding', online: 'Email and online tools', hr: 'HR software' };
  fetch('/api/partners')
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j || !j.partners || !j.partners.length) return;
      grid.innerHTML = '';
      j.partners.forEach(function (p) {
        var card = el('article', 'card');
        card.appendChild(el('p', 'eyebrow', NAMES[p.category] || p.category));
        card.appendChild(el('h3', '', p.name));
        card.appendChild(el('p', '', p.summary));
        var a = el('a', '', 'Visit ' + p.name);
        a.href = p.href;
        a.rel = 'sponsored noopener';
        a.target = '_blank';
        card.appendChild(a);
        card.appendChild(el('p', 'small', 'Partner link'));
        grid.appendChild(card);
      });
    })
    .catch(function () {});
})();
