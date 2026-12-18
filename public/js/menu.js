import { apiRequest } from './api.js';
import { escapeHtml, formatRupees, showToast } from './ui.js';

export function initMenu({ getCartQuantity, onUpdateQuantity }) {
  const menuGrid = document.getElementById('menu-grid');
  const emptyState = document.getElementById('menu-empty-state');
  const searchInput = document.getElementById('menu-search-input');
  const clearSearchBtn = document.getElementById('btn-clear-search');
  const resetFiltersBtn = document.getElementById('btn-reset-filters');
  const itemCountEl = document.getElementById('menu-item-count');
  const categoryTabs = document.querySelectorAll('.cat-tab');

  let allItems = [];
  let activeCategory = 'All Items';
  let searchTerm = '';

  function getDietBadgeClass(category) {
    if (category === 'Vegetarian') return '';
    if (category === 'Non-Vegetarian') return 'nonveg';
    return 'beverage';
  }

  function getFilteredItems() {
    const query = searchTerm.trim().toLowerCase();
    return allItems.filter((item) => {
      const catMatch =
        activeCategory === 'All Items' ||
        item.category.toLowerCase() === activeCategory.toLowerCase();
      const searchMatch =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query);
      return catMatch && searchMatch;
    });
  }

  function render() {
    const filtered = getFilteredItems();
    if (itemCountEl) {
      itemCountEl.textContent = String(allItems.length);
    }

    if (filtered.length === 0) {
      menuGrid.innerHTML = '';
      emptyState.classList.remove('hidden');
      return;
    }

    emptyState.classList.add('hidden');
    menuGrid.innerHTML = filtered
      .map((item) => {
        const qty = getCartQuantity(item.id);
        const badgeClass = getDietBadgeClass(item.category);
        const controlsHtml =
          qty > 0
            ? `
            <div class="qty-stepper" data-item-id="${item.id}">
              <button type="button" class="btn-qty-dec" data-id="${item.id}" aria-label="Decrease quantity of ${escapeHtml(item.name)}">−</button>
              <span>${qty} in cart</span>
              <button type="button" class="btn-qty-inc" data-id="${item.id}" aria-label="Increase quantity of ${escapeHtml(item.name)}">+</button>
            </div>
          `
            : `
            <button type="button" class="btn-add-cart" data-id="${item.id}">
              <span>+ Add to Cart</span>
            </button>
          `;

        return `
          <article class="food-card" data-menu-id="${item.id}">
            <div class="food-img-wrap">
              <img
                src="${escapeHtml(item.imageUrl)}"
                alt="${escapeHtml(item.name)}"
                class="food-img"
                loading="lazy"
                onerror="this.onerror=null;this.src='/images/food/fallback-dish.svg';"
              />
              <span class="food-cat-badge">
                <span class="diet-square ${badgeClass}" aria-hidden="true"></span>
                <span>${escapeHtml(item.category)}</span>
              </span>
              <span class="prep-pill">⏱ ${escapeHtml(item.prepTime)}</span>
            </div>
            <div class="food-card-body">
              <div class="food-title-row">
                <h3 class="food-name">${escapeHtml(item.name)}</h3>
                <span class="food-price">${formatRupees(item.price)}</span>
              </div>
              <p class="food-desc">${escapeHtml(item.description)}</p>
              <div class="food-card-footer">
                ${controlsHtml}
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  menuGrid.addEventListener('click', async (e) => {
    const addBtn = e.target.closest('.btn-add-cart');
    if (addBtn) {
      const id = Number(addBtn.dataset.id);
      await onUpdateQuantity(id, 1, true);
      return;
    }

    const incBtn = e.target.closest('.btn-qty-inc');
    if (incBtn) {
      const id = Number(incBtn.dataset.id);
      const current = getCartQuantity(id);
      await onUpdateQuantity(id, current + 1, false);
      return;
    }

    const decBtn = e.target.closest('.btn-qty-dec');
    if (decBtn) {
      const id = Number(decBtn.dataset.id);
      const current = getCartQuantity(id);
      await onUpdateQuantity(id, Math.max(0, current - 1), false);
    }
  });

  searchInput.addEventListener('input', () => {
    searchTerm = searchInput.value;
    clearSearchBtn.classList.toggle('hidden', searchTerm.length === 0);
    render();
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchTerm = '';
    clearSearchBtn.classList.add('hidden');
    render();
    searchInput.focus();
  });

  categoryTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      categoryTabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      activeCategory = tab.dataset.category || 'All Items';
      render();
    });
  });

  resetFiltersBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchTerm = '';
    clearSearchBtn.classList.add('hidden');
    activeCategory = 'All Items';
    categoryTabs.forEach((t) => {
      t.classList.toggle('active', t.dataset.category === 'All Items');
    });
    render();
  });

  async function loadMenu() {
    try {
      const data = await apiRequest('/api/menu');
      allItems = data.items || [];
      render();
    } catch (err) {
      showToast(err.message || 'Unable to load menu items.', 'error');
    }
  }

  return {
    loadMenu,
    render
  };
}
