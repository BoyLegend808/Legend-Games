/**
 * FAQ Controller
 * One answer is open at a time. The icon shows "+" when closed and "−" when open.
 */
document.addEventListener('DOMContentLoaded', () => {
  const items = [...document.querySelectorAll('.faq-item')];

  items.forEach(item => {
    const summary = item.querySelector('.faq-summary');
    const icon = item.querySelector('.faq-icon');
    if (!summary) return;

    const sync = () => {
      const open = item.open;
      summary.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (icon) icon.textContent = open ? '−' : '+';
    };

    sync();

    item.addEventListener('toggle', () => {
      sync();
      /* Close the other answers so the reader keeps their place. */
      if (item.open) {
        items.forEach(other => {
          if (other !== item && other.open) other.open = false;
        });
      }
    });
  });
});
