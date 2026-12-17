document.addEventListener('DOMContentLoaded', () => {
  // Instant client-side search filter for Point records, Vouchers, and Rewards tables
  const searchInput = document.getElementById('tableSearchInput');
  const table = document.getElementById('filterableTable');
  const rows = table ? Array.from(table.querySelectorAll('tbody tr')) : [];
  const showingCount = document.getElementById('showingCount');
  const clientEmpty = document.getElementById('clientEmptyState');
  const tableWrap = table?.closest('.table-wrap');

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

  // Generic modal helpers
  const openOverlay = (el, focusEl) => {
    if (!el) return;
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');
    if (focusEl) setTimeout(() => focusEl.focus(), 60);
  };

  const closeAllOverlays = () => {
    document.querySelectorAll('.modal-overlay.is-open').forEach((overlay) => {
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
    });
  };

  const resetFormLock = (formEl) => {
    if (!formEl) return;
    delete formEl.dataset.submitted;
    const btn = formEl.querySelector('button[type="submit"]');
    if (btn) {
      btn.classList.remove('is-loading');
      btn.disabled = false;
    }
  };

  document.querySelectorAll('[data-close-overlay]').forEach((btn) =>
    btn.addEventListener('click', closeAllOverlays)
  );
  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeAllOverlays();
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllOverlays();
  });

  // Voucher Modal (A3)
  const voucherModal = document.getElementById('voucherModal');
  const voucherForm = document.getElementById('voucherForm');
  const voucherTitle = document.getElementById('voucherModalTitle');
  const voucherHint = document.getElementById('voucherModalHint');
  const voucherSubmitLabel = voucherForm?.querySelector('.btn-label');

  const vId = document.getElementById('voucherId');
  const vName = document.getElementById('voucherName');
  const vDiscount = document.getElementById('voucherDiscount');
  const vExpire = document.getElementById('voucherExpire');
  const vDesc = document.getElementById('voucherDescription');
  const vPoint = document.getElementById('voucherPoint');
  const vStatus = document.getElementById('voucherStatus');
  const vImage = document.getElementById('voucherImage');

  const openAddVoucher = () => {
    if (!voucherForm) return;
    voucherForm.action = voucherForm.dataset.createUrl;
    voucherForm.reset();
    resetFormLock(voucherForm);
    if (vId) vId.value = '0';
    if (vPoint) vPoint.value = '0';
    if (voucherTitle) voucherTitle.textContent = 'Add voucher';
    if (voucherHint) voucherHint.textContent = 'Prefix test vouchers with your group number (e.g., G1 RM5 Off).';
    if (voucherSubmitLabel) voucherSubmitLabel.textContent = 'Save voucher';
    openOverlay(voucherModal, vName);
  };

  document.getElementById('btnAddVoucher')?.addEventListener('click', openAddVoucher);
  document.querySelectorAll('[data-open-voucher-add]').forEach((el) =>
    el.addEventListener('click', openAddVoucher)
  );

  document.querySelectorAll('.js-edit-voucher').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!voucherForm) return;
      voucherForm.action = voucherForm.dataset.editUrl;
      resetFormLock(voucherForm);

      if (vId) vId.value = btn.dataset.id || '0';
      if (vName) vName.value = btn.dataset.name || '';
      if (vDiscount) vDiscount.value = btn.dataset.discount || '';
      if (vExpire) vExpire.value = btn.dataset.expire || '';
      if (vDesc) vDesc.value = btn.dataset.description || '';
      if (vPoint) vPoint.value = btn.dataset.point || '0';
      if (vStatus) vStatus.value = btn.dataset.status || 'Active';
      if (vImage) vImage.value = btn.dataset.image || '';

      if (voucherTitle) voucherTitle.textContent = 'Edit voucher';
      if (voucherHint) voucherHint.textContent = 'Untouched fields and existing images are preserved.';
      if (voucherSubmitLabel) voucherSubmitLabel.textContent = 'Save changes';
      openOverlay(voucherModal, vName);
    });
  });

  // Reward Modal (A4*)
  const rewardModal = document.getElementById('rewardModal');
  const rewardForm = document.getElementById('rewardForm');
  const rewardTitle = document.getElementById('rewardModalTitle');
  const rewardHint = document.getElementById('rewardModalHint');
  const rewardSubmitLabel = rewardForm?.querySelector('.btn-label');

  const rId = document.getElementById('rewardId');
  const rName = document.getElementById('rewardName');
  const rPoint = document.getElementById('rewardPoint');
  const rExpire = document.getElementById('rewardExpire');
  const rDesc = document.getElementById('rewardDescription');
  const rCategory = document.getElementById('rewardCategory');
  const rStatus = document.getElementById('rewardStatus');
  const rImage = document.getElementById('rewardImage');

  const openAddReward = () => {
    if (!rewardForm) return;
    rewardForm.action = rewardForm.dataset.createUrl;
    rewardForm.reset();
    resetFormLock(rewardForm);
    if (rId) rId.value = '0';
    if (rewardTitle) rewardTitle.textContent = 'Add reward';
    if (rewardHint) rewardHint.textContent = 'Prefix test rewards with your group number (e.g., G1 Free Drink).';
    if (rewardSubmitLabel) rewardSubmitLabel.textContent = 'Save reward';
    openOverlay(rewardModal, rName);
  };

  document.getElementById('btnAddReward')?.addEventListener('click', openAddReward);
  document.querySelectorAll('[data-open-reward-add]').forEach((el) =>
    el.addEventListener('click', openAddReward)
  );

  document.querySelectorAll('.js-edit-reward').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!rewardForm) return;
      rewardForm.action = rewardForm.dataset.editUrl;
      resetFormLock(rewardForm);

      if (rId) rId.value = btn.dataset.id || '0';
      if (rName) rName.value = btn.dataset.name || '';
      if (rPoint) rPoint.value = btn.dataset.point || '0';
      if (rExpire) rExpire.value = btn.dataset.expire || '';
      if (rDesc) rDesc.value = btn.dataset.description || '';
      if (rCategory) rCategory.value = btn.dataset.category || '';
      if (rStatus) rStatus.value = btn.dataset.status || 'Active';
      if (rImage) rImage.value = btn.dataset.image || '';

      if (rewardTitle) rewardTitle.textContent = 'Edit reward';
      if (rewardHint) rewardHint.textContent = 'Untouched fields and existing images are preserved.';
      if (rewardSubmitLabel) rewardSubmitLabel.textContent = 'Save changes';
      openOverlay(rewardModal, rName);
    });
  });

  // Delete Reward Confirmation Modal (Rule 7)
  const deleteModal = document.getElementById('deleteRewardModal');
  const deleteForm = document.getElementById('deleteRewardForm');
  const deleteIdInput = document.getElementById('deleteRewardId');
  const deleteNameInput = document.getElementById('deleteRewardNameInput');
  const deleteLabel = document.getElementById('deleteRewardLabel');

  document.querySelectorAll('.js-delete-reward').forEach((btn) => {
    btn.addEventListener('click', () => {
      resetFormLock(deleteForm);
      const name = btn.dataset.name || 'this reward';
      if (deleteIdInput) deleteIdInput.value = btn.dataset.id || '0';
      if (deleteNameInput) deleteNameInput.value = name;
      if (deleteLabel) deleteLabel.textContent = `"${name}"`;
      openOverlay(deleteModal);
    });
  });
});