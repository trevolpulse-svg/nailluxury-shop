// On-site shopping assistant. Talks to /.netlify/functions/chat, which is grounded in data/products.json.
// Also exposes window.nlOpenChatWithChecklist(checklist) so the newsletter form can deliver
// the free checklist straight into this same chat window.
(function () {
  const MAX_MESSAGES = 16; // per browser session, keeps API cost predictable
  const KEY = 'nl_chat_count';
  const HISTORY_KEY = 'nl_chat_history';
  const TEASER_SEEN_KEY = 'nl_chat_teaser_seen';

  function getCount() { return Number(sessionStorage.getItem(KEY) || 0); }
  function setCount(n) { sessionStorage.setItem(KEY, String(n)); }
  function getHistory() { try { return JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; } }
  function setHistory(h) { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(-8))); }
  function track(event) { if (window.nlTrack) window.nlTrack(event); }

  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  function escapeHtml(text) {
    return text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  }

  function mdLinks(text) {
    return escapeHtml(text).replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="nofollow noopener sponsored">$1</a>');
  }

  function checklistToHtml(checklist) {
    const steps = checklist.routineSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join('');
    const products = checklist.products
      .map((p) => `<li><a href="${p.url}" target="_blank" rel="nofollow noopener sponsored">${escapeHtml(p.name)}</a>${p.price != null ? ` - \u2248$${Number(p.price).toFixed(2)}` : ''}</li>`)
      .join('');
    return `Here's your free nail care checklist! \ud83d\udc85<br><br><b>Your at-home routine:</b><ol>${steps}</ol><b>Top picks to try:</b><ol>${products}</ol>Prices are approximate, check Amazon for the current price. As an Amazon Associate, NailLuxury earns from qualifying purchases.`;
  }

  function build() {
    const wrap = el('div'); wrap.id = 'chatWidgetWrap';

    const teaser = el('div', null, '\ud83d\udc4b Need help choosing? <strong>Ask our Nail Consultant</strong>');
    teaser.id = 'chatTeaser';

    const toggle = el('button', null, '<span id="chatToggleIcon">\ud83d\udc85</span>');
    toggle.id = 'chatToggle';
    toggle.setAttribute('aria-label', 'Chat with your NailLuxury Nail Consultant');

    const panel = el('div'); panel.id = 'chatPanel';
    panel.innerHTML = `
      <div id="chatHeader"><span>\ud83d\udc85 Your Nail Consultant</span><button id="chatClose" aria-label="Close">\u2715</button></div>
      <div id="chatDisclaimer">AI assistant, not a human. Product links are Amazon affiliate links.</div>
      <div id="chatMessages"></div>
      <div id="chatLimitNote" style="display:none">You've reached the message limit for this session. Refresh the page to start a new chat.</div>
      <form id="chatForm">
        <input id="chatInput" type="text" placeholder="Ask about a nail product..." autocomplete="off" maxlength="300">
        <button type="submit">Send</button>
      </form>`;

    wrap.appendChild(teaser);
    wrap.appendChild(toggle);
    document.body.appendChild(wrap);
    document.body.appendChild(panel);

    const messages = panel.querySelector('#chatMessages');
    const form = panel.querySelector('#chatForm');
    const input = panel.querySelector('#chatInput');
    const limitNote = panel.querySelector('#chatLimitNote');
    let opened = false;

    function addMsg(role, html) {
      const m = el('div', 'msg ' + (role === 'user' ? 'user' : 'bot'), html);
      messages.appendChild(m);
      messages.scrollTop = messages.scrollHeight;
      return m;
    }

    function refreshLimit() {
      const remaining = MAX_MESSAGES - getCount();
      if (remaining <= 0) {
        limitNote.style.display = 'block';
        input.disabled = true;
        form.querySelector('button').disabled = true;
      }
    }

    function openPanel() {
      panel.classList.add('open');
      teaser.classList.remove('show');
      if (!opened) { opened = true; track('chat_open'); }
      input.focus();
    }

    // restore prior turns in this tab session
    getHistory().forEach((m) => addMsg(m.role, mdLinks(m.content)));
    if (!messages.children.length) {
      addMsg('assistant', mdLinks("Hi! I'm your Nail Consultant. Tell me what you're looking for - gel polish, strengthening care, tools - and your budget, and I'll suggest a few options from our catalog."));
    }
    refreshLimit();

    // Gentle one-time teaser bubble to draw attention to the widget, a few seconds after load.
    if (!sessionStorage.getItem(TEASER_SEEN_KEY)) {
      setTimeout(() => {
        if (!panel.classList.contains('open')) teaser.classList.add('show');
        sessionStorage.setItem(TEASER_SEEN_KEY, '1');
      }, 4000);
      setTimeout(() => teaser.classList.remove('show'), 14000);
    }

    toggle.addEventListener('click', () => { panel.classList.contains('open') ? panel.classList.remove('open') : openPanel(); });
    teaser.addEventListener('click', openPanel);
    panel.querySelector('#chatClose').addEventListener('click', () => panel.classList.remove('open'));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text || getCount() >= MAX_MESSAGES) return;

      addMsg('user', escapeHtml(text));
      track('chat_message');
      const history = getHistory();
      history.push({ role: 'user', content: text });
      input.value = '';
      input.disabled = true;
      const typing = addMsg('assistant', 'Thinking...');
      typing.classList.add('typing');

      try {
        const res = await fetch('/.netlify/functions/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text, history: history.slice(0, -1) }),
        });
        const data = await res.json();
        typing.remove();
        const reply = res.ok ? data.reply : (data.error || 'Something went wrong. Please try again.');
        addMsg('assistant', mdLinks(reply));
        history.push({ role: 'assistant', content: reply });
        setHistory(history);
      } catch {
        typing.remove();
        addMsg('assistant', "I couldn't reach the server. Please try again in a moment.");
      } finally {
        setCount(getCount() + 1);
        input.disabled = false;
        refreshLimit();
        if (!limitNote.style.display || limitNote.style.display === 'none') input.focus();
      }
    });

    window.nlOpenChatWithChecklist = function (checklist) {
      openPanel();
      const html = checklistToHtml(checklist);
      addMsg('assistant', html);
      const history = getHistory();
      history.push({ role: 'assistant', content: html });
      setHistory(history);
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
