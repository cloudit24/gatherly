// Gatherly site: install tabs, copy buttons and one reveal for the screenshots. The page is complete
// without this file; it only adds behaviour.
(() => {
  // Tabs: click or arrow keys move between Linux/macOS and Windows.
  for (const root of document.querySelectorAll('[data-tabs]')) {
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    const select = (tab) => {
      for (const t of tabs) {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      }
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', (e) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = tabs[(i + step + tabs.length) % tabs.length];
        select(next);
        next.focus();
      });
    });
  }

  // Copy buttons: copy the command next to them and say so.
  const status = document.querySelector('.status');
  for (const btn of document.querySelectorAll('[data-copy]')) {
    btn.addEventListener('click', async () => {
      const text = document.getElementById(btn.dataset.copy).textContent;
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = 'Copied';
        if (status) status.textContent = 'Command copied. Paste it into a terminal on your server.';
      } catch {
        if (status) status.textContent = 'Could not copy here. Select the command and copy it.';
      }
      setTimeout(() => (btn.textContent = 'Copy'), 2000);
    });
  }

  // One reveal: screenshots rise in as they come into view, only when motion is welcome.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const proofs = [...document.querySelectorAll('.section .proof')].filter((p) => p.getBoundingClientRect().top > innerHeight);
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.remove('is-waiting'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -10% 0px' });
  for (const p of proofs) { p.classList.add('is-waiting'); io.observe(p); }
})();
