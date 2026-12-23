document.addEventListener('DOMContentLoaded', () => {
  // Mobile sidebar drawer
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  const menuBtn = document.getElementById('mobileMenuBtn');

  const closeSidebar = () => {
    sidebar?.classList.remove('is-open');
    backdrop?.classList.remove('is-open');
  };

  menuBtn?.addEventListener('click', () => {
    sidebar?.classList.toggle('is-open');
    backdrop?.classList.toggle('is-open');
  });
  backdrop?.addEventListener('click', closeSidebar);

  // Toast auto-dismiss & close
  document.querySelectorAll('.toast').forEach((toast) => {
    toast.querySelector('.toast-close')?.addEventListener('click', () => toast.remove());
    const delay = Number(toast.dataset.autoDismiss || 0);
    if (delay > 0) {
      setTimeout(() => toast.remove(), delay);
    }
  });

  // Instant client-side search filter for Members table
  const searchInput = document.getElementById('memberSearchInput');
  const rows = Array.from(document.querySelectorAll('#membersTable tbody tr'));
  const showingCount = document.getElementById('showingCount');
  const clientEmpty = document.getElementById('clientEmptyState');
  const tableWrap = document.querySelector('#membersTable')?.closest('.table-wrap');

  if (searchInput && rows.length > 0) {
    searchInput.addEventListener('input', () => {
      const q = searchInput.value.trim().toLowerCase();
      let visible = 0;

      rows.forEach((row) => {
        const match = !q || (row.dataset.search || '').includes(q);
        row.classList.toggle('is-hidden', !match);
        if (match) visible++;
      });

      if (showingCount) showingCount.textContent = String(visible);
      clientEmpty?.classList.toggle('is-hidden', visible > 0);
      tableWrap?.classList.toggle('is-hidden', visible === 0);
    });
  }

  // Add / Edit Member modal
  const modal = document.getElementById('memberModal');
  const form = document.getElementById('memberForm');
  const modalTitle = document.getElementById('memberModalTitle');
  const modalHint = document.getElementById('memberModalHint');
  const passwordInput = document.getElementById('memberPassword');
  const passwordHint = document.getElementById('passwordHint');
  const submitBtn = document.getElementById('memberSubmitBtn');
  const submitLabel = submitBtn?.querySelector('.btn-label');

  const idInput = document.getElementById('memberId');
  const nameInput = document.getElementById('memberName');
  const phoneInput = document.getElementById('memberPhone');
  const emailInput = document.getElementById('memberEmail');
  const birthDateInput = document.getElementById('memberBirthDate');
  const tierSelect = document.getElementById('memberTier');
  const statusSelect = document.getElementById('memberStatus');

  const normalizeDate = (raw) => {
    if (!raw) return '';
    const match = String(raw).match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
  };

  const openModal = () => {
    if (!modal) return;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => nameInput?.focus(), 60);
  };

  const closeModal = () => {
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  };

  const openAddModal = () => {
    if (!form) return;
    form.action = form.dataset.createUrl;
    form.reset();
    delete form.dataset.submitted;
    submitBtn?.classList.remove('is-loading');
    if (submitBtn) submitBtn.disabled = false;

    if (idInput) idInput.value = '0';
    if (modalTitle) modalTitle.textContent = 'Add member';
    if (modalHint) modalHint.textContent = 'Prefix test names with your group number (e.g., G1 Aina).';
    if (passwordInput) {
      passwordInput.required = true;
      passwordInput.placeholder = 'Enter password';
    }
    if (passwordHint) passwordHint.textContent = '(required, min. 6 chars)';
    if (submitLabel) submitLabel.textContent = 'Save member';
    openModal();
  };

  document.getElementById('btnAddMember')?.addEventListener('click', openAddModal);
  document.querySelectorAll('[data-open-add]').forEach((el) => el.addEventListener('click', openAddModal));

  document.querySelectorAll('.js-edit-member').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!form) return;
      form.action = form.dataset.editUrl;
      delete form.dataset.submitted;
      submitBtn?.classList.remove('is-loading');
      if (submitBtn) submitBtn.disabled = false;

      if (idInput) idInput.value = btn.dataset.id || '0';
      if (nameInput) nameInput.value = btn.dataset.name || '';
      if (phoneInput) phoneInput.value = btn.dataset.phone || '';
      if (emailInput) emailInput.value = btn.dataset.email || '';
      if (birthDateInput) birthDateInput.value = normalizeDate(btn.dataset.birthdate);
      if (tierSelect) tierSelect.value = btn.dataset.tier || 'Member';
      if (statusSelect) statusSelect.value = btn.dataset.status || 'Active';
      if (passwordInput) {
        passwordInput.value = '';
        passwordInput.required = false;
        passwordInput.placeholder = 'Leave blank to keep current';
      }
      if (passwordHint) passwordHint.textContent = '(optional)';
      if (modalTitle) modalTitle.textContent = 'Edit member';
      if (modalHint) modalHint.textContent = 'Other account details and existing password stay intact.';
      if (submitLabel) submitLabel.textContent = 'Save changes';
      openModal();
    });
  });

  document.querySelectorAll('[data-close-modal]').forEach((el) => el.addEventListener('click', closeModal));
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      closeSidebar();
    }
  });

  // Loading spinner + prevent double submit
  document.querySelectorAll('.js-submit-lock').forEach((lockedForm) => {
    lockedForm.addEventListener('submit', (e) => {
      if (!lockedForm.checkValidity()) return;
      if (lockedForm.dataset.submitted === 'true') {
        e.preventDefault();
        return;
      }
      lockedForm.dataset.submitted = 'true';
      const btn = lockedForm.querySelector('button[type="submit"]');
      if (btn) {
        btn.classList.add('is-loading');
        setTimeout(() => { btn.disabled = true; }, 0);
      }
    });
  });
});