import { apiRequest } from './api.js';
import { escapeHtml, formatRupees, showToast } from './ui.js';

export function initCart({ onCartChanged, onNavigate }) {
  const headerBadge = document.getElementById('header-cart-badge');
  const floatingBar = document.getElementById('floating-cart-bar');
  const floatingCount = document.getElementById('floating-cart-count');
  const floatingTotal = document.getElementById('floating-cart-total');

  const cartFilledLayout = document.getElementById('cart-filled-layout');
  const cartEmptyState = document.getElementById('cart-empty-state');
  const cartItemsList = document.getElementById('cart-items-list');
  const btnClearCart = document.getElementById('btn-clear-cart');

  const summaryCountEl = document.getElementById('cart-summary-count');
  const summarySubtotalEl = document.getElementById('cart-summary-subtotal');
  const summaryTotalEl = document.getElementById('cart-summary-total');

  let cartState = {
    items: [],
    totalCount: 0,
    grandTotal: 0
  };

  function recalculateTotals(items) {
    let totalCount = 0;
    let grandTotal = 0;
    const normalized = (items || []).map((item) => {
      const price = Math.max(0, Number(item.price) || 0);
      const quantity = Math.max(0, Math.floor(Number(item.quantity) || 0));
      const itemTotal = price * quantity;
      totalCount += quantity;
      grandTotal += itemTotal;
      return { ...item, price, quantity, itemTotal };
    });
    return { items: normalized, totalCount, grandTotal };
  }

  function updateIndicators(activeView) {
    const count = cartState.totalCount;
    const total = cartState.grandTotal;

    if (headerBadge) {
      headerBadge.textContent = String(count);
      headerBadge.classList.toggle('hidden', count === 0);
    }

    if (floatingBar) {
      const shouldShowFloating = count > 0 && activeView === 'menu';
      floatingBar.classList.toggle('hidden', !shouldShowFloating);
      floatingCount.textContent = `${count} ${count === 1 ? 'item' : 'items'}`;
      floatingTotal.textContent = formatRupees(total);
    }
  }

  function renderCart() {
    const { items, totalCount, grandTotal } = cartState;

    if (!items.length) {
      cartFilledLayout.classList.add('hidden');
      cartEmptyState.classList.remove('hidden');
      btnClearCart.classList.add('hidden');
      cartItemsList.innerHTML = '';
      summaryCountEl.textContent = '0';
      summarySubtotalEl.textContent = '₹0';
      summaryTotalEl.textContent = '₹0';
      return;
    }

    cartEmptyState.classList.add('hidden');
    cartFilledLayout.classList.remove('hidden');
    btnClearCart.classList.remove('hidden');

    cartItemsList.innerHTML = items
      .map(
        (item) => `
      <div class="cart-item-row" data-id="${item.menuItemId}">
        <img
          src="${escapeHtml(item.imageUrl)}"
          alt="${escapeHtml(item.name)}"
          class="cart-item-thumb"
          onerror="this.onerror=null;this.src='/images/food/fallback-dish.svg';"
        />
        <div class="cart-item-info">
          <h4>${escapeHtml(item.name)}</h4>
          <div class="cart-item-meta">${formatRupees(item.price)} each • ${escapeHtml(item.category)}</div>
        </div>
        <div class="cart-item-controls">
          <div class="cart-row-top">
            <div class="cart-stepper">
              <button type="button" class="btn-cart-dec" data-id="${item.menuItemId}" aria-label="Decrease ${escapeHtml(item.name)}">−</button>
              <span>${item.quantity}</span>
              <button type="button" class="btn-cart-inc" data-id="${item.menuItemId}" aria-label="Increase ${escapeHtml(item.name)}">+</button>
            </div>
            <span class="cart-line-total">${formatRupees(item.itemTotal)}</span>
          </div>
          <button type="button" class="btn-remove-item" data-id="${item.menuItemId}">Remove item</button>
        </div>
      </div>
    `
      )
      .join('');

    summaryCountEl.textContent = String(totalCount);
    summarySubtotalEl.textContent = formatRupees(grandTotal);
    summaryTotalEl.textContent = formatRupees(grandTotal);
  }

  async function loadCart() {
    try {
      const data = await apiRequest('/api/cart');
      cartState = recalculateTotals(data.items);
      renderCart();
      onCartChanged(cartState);
    } catch (err) {
      if (err.status !== 401) {
        showToast(err.message || 'Unable to load cart.', 'error');
      }
    }
  }

  async function setItemQuantity(menuItemId, quantity, notifyOnAdd = false) {
    const safeQty = Math.max(0, Math.min(50, Math.floor(Number(quantity) || 0)));
    try {
      const data = await apiRequest('/api/cart', {
        method: 'PUT',
        body: { menuItemId, quantity: safeQty }
      });
      cartState = recalculateTotals(data.items);
      renderCart();
      onCartChanged(cartState);
      if (notifyOnAdd && safeQty === 1) {
        const added = cartState.items.find((i) => i.menuItemId === menuItemId);
        showToast(`${added ? added.name : 'Item'} added to cart`, 'success');
      }
    } catch (err) {
      showToast(err.message || 'Could not update cart.', 'error');
    }
  }

  async function clearCart() {
    try {
      const data = await apiRequest('/api/cart', { method: 'DELETE' });
      cartState = recalculateTotals(data.items);
      renderCart();
      onCartChanged(cartState);
      showToast('Cart cleared.', 'info');
    } catch (err) {
      showToast(err.message || 'Could not clear cart.', 'error');
    }
  }

  cartItemsList.addEventListener('click', async (e) => {
    const incBtn = e.target.closest('.btn-cart-inc');
    if (incBtn) {
      const id = Number(incBtn.dataset.id);
      const item = cartState.items.find((i) => i.menuItemId === id);
      if (item) await setItemQuantity(id, item.quantity + 1);
      return;
    }

    const decBtn = e.target.closest('.btn-cart-dec');
    if (decBtn) {
      const id = Number(decBtn.dataset.id);
      const item = cartState.items.find((i) => i.menuItemId === id);
      if (item) await setItemQuantity(id, Math.max(0, item.quantity - 1));
      return;
    }

    const removeBtn = e.target.closest('.btn-remove-item');
    if (removeBtn) {
      const id = Number(removeBtn.dataset.id);
      await setItemQuantity(id, 0);
      showToast('Item removed from cart.', 'info');
    }
  });

  btnClearCart.addEventListener('click', clearCart);
  document.getElementById('btn-continue-shopping').addEventListener('click', () => onNavigate('menu'));
  document.getElementById('btn-empty-cart-menu').addEventListener('click', () => onNavigate('menu'));
  document.getElementById('btn-floating-view-cart').addEventListener('click', () => onNavigate('cart'));
  document.getElementById('btn-proceed-checkout').addEventListener('click', () => {
    if (!cartState.items.length) {
      showToast('Add items to your cart before checking out.', 'error');
      return;
    }
    onNavigate('checkout');
  });

  return {
    loadCart,
    setItemQuantity,
    renderCart,
    updateIndicators,
    getState: () => cartState,
    getQuantity: (menuItemId) => {
      const found = cartState.items.find((i) => i.menuItemId === menuItemId);
      return found ? found.quantity : 0;
    },
    resetLocal: () => {
      cartState = { items: [], totalCount: 0, grandTotal: 0 };
      renderCart();
      updateIndicators('menu');
    }
  };
}
