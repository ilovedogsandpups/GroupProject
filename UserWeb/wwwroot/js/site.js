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

  // Digital Receipt Modal (UserWeb History)
  const receiptModal = document.getElementById('receiptModal');
  if (!receiptModal) return;

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };

  const setOptionalRow = (rowId, valueId, value) => {
    const row = document.getElementById(rowId);
    const val = document.getElementById(valueId);
    const hasValue = value !== null && value !== undefined && String(value).trim() !== '';
    row?.classList.toggle('is-hidden', !hasValue);
    if (val && hasValue) val.textContent = value;
    return hasValue;
  };

  const openReceipt = (row) => {
    const d = row.dataset;

    setText('rcpType', d.type || 'Transaction');
    setText('rcpDate', d.date || '—');
    setText('rcpMember', d.member || 'Member');
    setText('rcpPhone', d.phone || '—');
    setText('rcpDescription', d.description || 'Transaction');

    setOptionalRow('rcpStatusRow', 'rcpStatus', d.status || '');
    setOptionalRow('rcpRefRow', 'rcpRef', d.reference || '');
    setOptionalRow('rcpMerchantRow', 'rcpMerchant', d.merchant || '');
    setOptionalRow('rcpStaffRow', 'rcpStaff', d.staff || '');

    const subtotalNum = d.subtotal ? Number(d.subtotal) : NaN;
    const discountNum = d.discount ? Number(d.discount) : NaN;
    const amountNum = d.amount ? Number(d.amount) : NaN;

    const showSubtotal = !Number.isNaN(subtotalNum) && subtotalNum > 0 &&
      (!Number.isNaN(discountNum) && discountNum > 0 || (!Number.isNaN(amountNum) && subtotalNum !== amountNum));
    const showDiscount = !Number.isNaN(discountNum) && discountNum > 0;
    const showAmount = !Number.isNaN(amountNum) && amountNum > 0;

    const anyTotal = [
      setOptionalRow('rcpSubtotalRow', 'rcpSubtotal', showSubtotal ? `RM ${subtotalNum.toFixed(2)}` : ''),
      setOptionalRow('rcpDiscountRow', 'rcpDiscount', showDiscount ? `- RM ${discountNum.toFixed(2)}` : ''),
      setOptionalRow('rcpAmountRow', 'rcpAmount', showAmount ? `RM ${amountNum.toFixed(2)}` : ''),
      setOptionalRow('rcpMethodRow', 'rcpMethod', d.method || '')
    ].some(Boolean);

    document.getElementById('rcpTotalsBlock')?.classList.toggle('is-hidden', !anyTotal);

    const pointsBox = document.getElementById('rcpPointsBox');
    const pointsVal = document.getElementById('rcpPoints');
    const hasPoints = d.points !== undefined && d.points !== '';
    pointsBox?.classList.toggle('is-hidden', !hasPoints);
    if (hasPoints && pointsBox && pointsVal) {
      const pts = Number(d.points);
      pointsBox.classList.toggle('is-negative', pts < 0);
      pointsVal.textContent = `${pts >= 0 ? '+' : ''}${pts} pts`;
    }

    receiptModal.classList.add('is-open');
    receiptModal.setAttribute('aria-hidden', 'false');
  };

  const closeReceipt = () => {
    receiptModal.classList.remove('is-open');
    receiptModal.setAttribute('aria-hidden', 'true');
  };

  document.querySelectorAll('.js-open-receipt').forEach((row) => {
    row.addEventListener('click', () => openReceipt(row));
  });

  document.querySelectorAll('[data-close-receipt]').forEach((btn) => {
    btn.addEventListener('click', closeReceipt);
  });

  receiptModal.addEventListener('click', (e) => {
    if (e.target === receiptModal) closeReceipt();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeReceipt();
  });

  document.getElementById('btnPrintReceipt')?.addEventListener('click', () => {
    window.print();
  });
});