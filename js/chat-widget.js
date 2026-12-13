// On-site shopping assistant. Talks to /.netlify/functions/chat, which is grounded in data/products.json.
(function () {
  const MAX_MESSAGES = 16; // per browser session, keeps API cost predictable
  const KEY = 'nl_chat_count';
  const HISTORY_KEY = 'nl_chat_history';

  function getCount() { return Number(sessionStorage.getItem(KEY) || 0); }
  function setCount(n) { sessionStorage.setItem(KEY, String(n)); }
  function getHistory() { try { return JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; } }
  function setHistory(h) { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(-8))); }

  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  function mdLinks(text) {
    const esc = text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    return esc.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="nofollow noopener sponsored">$1</a>');
  }

  function build() {
    const toggle = el('button', null, '💬');
    toggle.id = 'chatToggle';
    toggle.setAttribute('aria-label', 'Ask the NailLuxury assistant');

    const panel = el('div'); panel.id = 'chatPanel';
    panel.innerHTML = `
      <div id="chatHeader"><span>💅 NailLuxury Assistant</span><button id="chatClose" aria-label="Close">✕</button></div>
      <div id="chatDisclaimer">AI assistant, not a human. Product links are Amazon affiliate links.</div>
      <div id="chatMessages"></div>
      <div id="chatLimitNote" style="display:none">You've reached the message limit for this session. Refresh the page to start a new chat.</div>
      <form id="chatForm">
        <input id="chatInput" type="text" placeholder="Ask about a nail product..." autocomplete="off" maxlength="300">
        <button type="submit">Send</button>
      </form>`;

    document.body.appendChild(toggle);
    document.body.appendChild(panel);

    const messages = panel.querySelector('#chatMessages');
    const form = panel.querySelector('#chatForm');
    const input = panel.querySelector('#chatInput');
    const limitNote = panel.querySelector('#chatLimitNote');

    function addMsg(role, text) {
      const m = el('div', 'msg ' + (role === 'user' ? 'user' : 'bot'), role === 'user' ? text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])) : mdLinks(text));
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

    // restore prior turns in this tab session
    getHistory().forEach((m) => addMsg(m.role, m.content));
    if (!messages.children.length) {
      addMsg('assistant', "Hi! I'm the NailLuxury assistant. Tell me what you're looking for - gel polish, strengthening care, tools - and your budget, and I'll suggest a few options from our catalog.");
    }
    refreshLimit();

    toggle.addEventListener('click', () => { panel.classList.toggle('open'); if (panel.classList.contains('open')) input.focus(); });
    panel.querySelector('#chatClose').addEventListener('click', () => panel.classList.remove('open'));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text || getCount() >= MAX_MESSAGES) return;

      addMsg('user', text);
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
        addMsg('assistant', reply);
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
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
