document.addEventListener('DOMContentLoaded', () => {
  // Toast auto-dismiss & close
  document.querySelectorAll('.toast').forEach((toast) => {
    toast.querySelector('.toast-close')?.addEventListener('click', () => toast.remove());
    const delay = Number(toast.dataset.autoDismiss || 0);
    if (delay > 0) setTimeout(() => toast.remove(), delay);
  });

  // Loading spinner on Refresh click
  document.getElementById('refreshBtn')?.addEventListener('click', (e) => {
    e.currentTarget.classList.add('is-spinning');
  });

  // Loading spinner + double-submit guard
  document.querySelectorAll('.js-submit-lock').forEach((form) => {
    form.addEventListener('submit', (e) => {
      if (!form.checkValidity()) return;
      if (form.dataset.submitted === 'true') {
        e.preventDefault();
        return;
      }
      form.dataset.submitted = 'true';
      const btn = form.querySelector('button[type="submit"]');
      if (btn) {
        btn.classList.add('is-loading');
        setTimeout(() => { btn.disabled = true; }, 0);
      }
    });
  });
});