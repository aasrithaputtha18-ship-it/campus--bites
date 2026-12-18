import { apiRequest } from './api.js';
import { escapeHtml, formatDateTime, formatRupees, showToast } from './ui.js';

export function initCheckoutAndOrders({ getStudent, getCartState, onOrderCompleted, onNavigate }) {
  // Checkout DOM
  const studentNameEl = document.getElementById('checkout-student-name');
  const rollNumberEl = document.getElementById('checkout-roll-number');
  const deptEl = document.getElementById('checkout-department');
  const yearEl = document.getElementById('checkout-year');
  const tbodyEl = document.getElementById('checkout-items-tbody');
  const notesInput = document.getElementById('checkout-notes');
  const itemCountEl = document.getElementById('checkout-item-count');
  const subtotalEl = document.getElementById('checkout-subtotal');
  const grandTotalEl = document.getElementById('checkout-grand-total');
  const placeOrderBtn = document.getElementById('btn-place-order');
  const placeOrderAmountEl = document.getElementById('btn-place-order-amount');

  // Demo UPI Modal DOM
  const upiModal = document.getElementById('upi-modal');
  const upiStepSelect = document.getElementById('upi-step-select');
  const upiStepProcessing = document.getElementById('upi-step-processing');
  const upiStepSuccess = document.getElementById('upi-step-success');
  const upiPayableAmount = document.getElementById('upi-payable-amount');
  const upiSelectedAppLabel = document.getElementById('upi-selected-app-label');
  const upiDemoIdInput = document.getElementById('upi-demo-id');
  const upiPayNowAmount = document.getElementById('btn-pay-now-amount');
  const upiProcessingText = document.getElementById('upi-processing-text');
  const upiOptionButtons = document.querySelectorAll('.upi-option-card');

  // Confirmation DOM
  const confirmOrderIdEl = document.getElementById('confirm-order-id');
  const confirmStudentNameEl = document.getElementById('confirm-student-name');
  const confirmRollNumberEl = document.getElementById('confirm-roll-number');
  const confirmPaymentMethodEl = document.getElementById('confirm-payment-method');
  const confirmPaymentStatusEl = document.getElementById('confirm-payment-status');
  const confirmItemsListEl = document.getElementById('confirm-items-list');
  const confirmTotalAmountEl = document.getElementById('confirm-total-amount');

  // Orders History DOM
  const ordersListEl = document.getElementById('orders-list');
  const ordersEmptyState = document.getElementById('orders-empty-state');

  let selectedPaymentMethod = 'Google Pay';
  let isProcessingPayment = false;

  function renderCheckout() {
    const student = getStudent();
    const cart = getCartState();
    if (!student) return;

    studentNameEl.textContent = student.studentName;
    rollNumberEl.textContent = student.rollNumber;
    deptEl.textContent = student.department;
    yearEl.textContent = student.yearOfStudy;

    tbodyEl.innerHTML = cart.items
      .map(
        (item) => `
      <tr>
        <td><strong>${escapeHtml(item.name)}</strong></td>
        <td>${formatRupees(item.price)}</td>
        <td>× ${item.quantity}</td>
        <td class="text-right"><strong>${formatRupees(item.itemTotal)}</strong></td>
      </tr>
    `
      )
      .join('');

    itemCountEl.textContent = String(cart.totalCount);
    subtotalEl.textContent = formatRupees(cart.grandTotal);
    grandTotalEl.textContent = formatRupees(cart.grandTotal);
    placeOrderAmountEl.textContent = formatRupees(cart.grandTotal);
  }

  function openUpiModal() {
    const cart = getCartState();
    const student = getStudent();
    if (!cart.items.length) {
      showToast('Your cart is empty.', 'error');
      onNavigate('menu');
      return;
    }

    upiPayableAmount.textContent = formatRupees(cart.grandTotal);
    upiPayNowAmount.textContent = formatRupees(cart.grandTotal);
    if (student && upiDemoIdInput) {
      upiDemoIdInput.value = `${student.rollNumber.toLowerCase()}@campusdemo`;
    }

    showUpiStep('select');
    upiModal.classList.remove('hidden');
  }

  function closeUpiModal() {
    if (isProcessingPayment) return;
    upiModal.classList.add('hidden');
  }

  function showUpiStep(step) {
    upiStepSelect.classList.toggle('hidden', step !== 'select');
    upiStepProcessing.classList.toggle('hidden', step !== 'processing');
    upiStepSuccess.classList.toggle('hidden', step !== 'success');
  }

  upiOptionButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      upiOptionButtons.forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedPaymentMethod = btn.dataset.method || 'Google Pay';
      upiSelectedAppLabel.textContent = selectedPaymentMethod;
    });
  });

  document.getElementById('btn-back-to-cart').addEventListener('click', () => onNavigate('cart'));
  placeOrderBtn.addEventListener('click', openUpiModal);
  document.getElementById('btn-close-upi').addEventListener('click', closeUpiModal);
  document.getElementById('btn-cancel-upi').addEventListener('click', closeUpiModal);

  document.getElementById('btn-pay-now').addEventListener('click', async () => {
    const cart = getCartState();
    if (!cart.items.length || isProcessingPayment) return;

    const upiId = (upiDemoIdInput.value || '').trim();
    if (!upiId || !upiId.includes('@')) {
      showToast('Please enter a valid simulated UPI ID (e.g., student@campusdemo).', 'error');
      return;
    }

    isProcessingPayment = true;
    showUpiStep('processing');
    upiProcessingText.textContent = `Simulating Demo UPI verification via ${selectedPaymentMethod}...`;

    try {
      // Simulated processing animation (1.4s)
      await new Promise((resolve) => setTimeout(resolve, 1400));

      const response = await apiRequest('/api/orders', {
        method: 'POST',
        body: {
          paymentMethod: selectedPaymentMethod,
          upiId,
          notes: (notesInput.value || '').trim(),
          items: cart.items.map((item) => ({
            menuItemId: item.menuItemId,
            quantity: item.quantity
          }))
        }
      });

      showUpiStep('success');
      await new Promise((resolve) => setTimeout(resolve, 950));

      isProcessingPayment = false;
      upiModal.classList.add('hidden');
      notesInput.value = '';

      renderConfirmation(response.order);
      await onOrderCompleted();
      onNavigate('confirmation');
      showToast('ORDER SUCCESSFULLY PLACED!', 'success');
    } catch (err) {
      isProcessingPayment = false;
      showUpiStep('select');
      showToast(err.message || 'Demo payment simulation failed.', 'error');
    }
  });

  function renderConfirmation(order) {
    if (!order) return;
    confirmOrderIdEl.textContent = order.orderCode;
    confirmStudentNameEl.textContent = order.studentName;
    confirmRollNumberEl.textContent = order.rollNumber;
    confirmPaymentMethodEl.textContent = `${order.paymentMethod} (${order.paymentReference})`;
    confirmPaymentStatusEl.textContent = order.paymentStatus;
    confirmTotalAmountEl.textContent = formatRupees(order.grandTotal);

    confirmItemsListEl.innerHTML = order.items
      .map(
        (item) => `
      <div class="confirm-item-line">
        <span>${escapeHtml(item.itemName)} × ${item.quantity} (${formatRupees(item.unitPrice)} each)</span>
        <strong>${formatRupees(item.itemTotal)}</strong>
      </div>
    `
      )
      .join('');
  }

  async function loadOrders() {
    try {
      const data = await apiRequest('/api/orders');
      const orders = data.orders || [];

      if (!orders.length) {
        ordersListEl.innerHTML = '';
        ordersEmptyState.classList.remove('hidden');
        return;
      }

      ordersEmptyState.classList.add('hidden');
      ordersListEl.innerHTML = orders
        .map(
          (order) => `
        <article class="order-history-card">
          <div class="order-card-top">
            <div>
              <div class="order-code-tag">${escapeHtml(order.orderCode)}</div>
              <div class="order-date">${escapeHtml(formatDateTime(order.createdAt))}</div>
            </div>
            <div class="order-badges">
              <span class="badge-pill badge-method">${escapeHtml(order.paymentMethod)}</span>
              <span class="badge-pill badge-paid">${escapeHtml(order.paymentStatus)}</span>
            </div>
          </div>

          <div class="order-items-mini">
            ${order.items
              .map(
                (item) => `
              <div class="order-item-mini-row">
                <span>${escapeHtml(item.itemName)} × ${item.quantity}</span>
                <strong>${formatRupees(item.itemTotal)}</strong>
              </div>
            `
              )
              .join('')}
          </div>

          <div class="order-card-bottom">
            <span>Ref: ${escapeHtml(order.paymentReference)}</span>
            <span class="order-total-pill">Total: ${formatRupees(order.grandTotal)}</span>
          </div>
        </article>
      `
        )
        .join('');
    } catch (err) {
      if (err.status !== 401) {
        showToast(err.message || 'Unable to load order history.', 'error');
      }
    }
  }

  document.getElementById('btn-confirm-back-menu').addEventListener('click', () => onNavigate('menu'));
  document.getElementById('btn-confirm-view-orders').addEventListener('click', () => onNavigate('orders'));
  document.getElementById('btn-orders-back-menu').addEventListener('click', () => onNavigate('menu'));
  document.getElementById('btn-orders-start').addEventListener('click', () => onNavigate('menu'));

  return {
    renderCheckout,
    loadOrders
  };
}
