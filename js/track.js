// Lightweight analytics beacon + newsletter -> chat checklist wiring.
// No cookies, no personal data beyond the email the person types into the form.
(function () {
  function track(event) {
    try {
      const payload = JSON.stringify({ event });
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/.netlify/functions/track', new Blob([payload], { type: 'application/json' }));
      } else {
        fetch('/.netlify/functions/track', { method: 'POST', body: payload, keepalive: true });
      }
    } catch { /* analytics should never break the page */ }
  }
  window.nlTrack = track;
  track('visit');

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.querySelector('.newsletter-form');
    if (!form) return;
    const button = form.querySelector('button[type="submit"]');
    const input = form.querySelector('input[name="email"]');
    const errorEl = document.createElement('p');
    errorEl.style.cssText = 'color:#c0392b;font-size:.85rem;margin-top:.5rem;display:none';
    form.appendChild(errorEl);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = (input.value || '').trim();
      errorEl.style.display = 'none';
      if (!email) return;

      button.disabled = true;
      const originalText = button.textContent;
      button.textContent = 'Sending...';

      try {
        const res = await fetch('/.netlify/functions/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Something went wrong.');

        track('checklist_request');
        document.getElementById('subscribeForm').style.display = 'none';
        document.getElementById('subscribeSuccess').classList.add('show');

        if (window.nlOpenChatWithChecklist) window.nlOpenChatWithChecklist(data.checklist);
      } catch (err) {
        errorEl.textContent = err.message || 'Something went wrong. Please try again.';
        errorEl.style.display = 'block';
      } finally {
        button.disabled = false;
        button.textContent = originalText;
      }
    });
  });
})();
