import { apiRequest } from './api.js';
import { initAuth } from './auth.js';
import { initMenu } from './menu.js';
import { initCart } from './cart.js';
import { initCheckoutAndOrders } from './checkout.js';
import { showToast } from './ui.js';

document.addEventListener('DOMContentLoaded', async () => {
  const bootLoader = document.getElementById('boot-loader');
  const authShell = document.getElementById('auth-shell');
  const appShell = document.getElementById('app-shell');

  const welcomeNameEl = document.getElementById('welcome-student-name');
  const welcomeRollEl = document.getElementById('welcome-student-roll');
  const avatarEl = document.getElementById('student-avatar');
  const heroTitleEl = document.getElementById('dashboard-welcome-title');

  const navButtons = document.querySelectorAll('.nav-btn');
  const viewSections = {
    menu: document.getElementById('view-menu'),
    cart: document.getElementById('view-cart'),
    checkout: document.getElementById('view-checkout'),
    confirmation: document.getElementById('view-confirmation'),
    orders: document.getElementById('view-orders')
  };

  let currentStudent = null;
  let activeView = 'menu';

  let menuController;
  let cartController;
  let checkoutController;

  function setAuthenticatedUI(student) {
    currentStudent = student;
    document.body.classList.remove('state-auth');
    document.body.classList.add('state-app');
    authShell.classList.add('hidden');
    appShell.classList.remove('hidden');

    const firstName = student.studentName.trim().split(/\s+/)[0] || student.studentName;
    welcomeNameEl.textContent = `Welcome, ${firstName}!`;
    welcomeRollEl.textContent = `${student.rollNumber} • ${student.department}`;
    avatarEl.textContent = firstName.charAt(0).toUpperCase();
    heroTitleEl.textContent = `Welcome, ${student.studentName}! What are you craving today?`;
  }

  function setUnauthenticatedUI() {
    currentStudent = null;
    document.body.classList.remove('state-app');
    document.body.classList.add('state-auth');
    appShell.classList.add('hidden');
    authShell.classList.remove('hidden');
  }

  function navigateTo(viewName) {
    if (!viewSections[viewName]) return;
    activeView = viewName;

    Object.entries(viewSections).forEach(([key, section]) => {
      section.classList.toggle('hidden', key !== viewName);
    });

    navButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    if (viewName === 'cart') {
      cartController.renderCart();
    } else if (viewName === 'checkout') {
      checkoutController.renderCheckout();
    } else if (viewName === 'orders') {
      checkoutController.loadOrders();
    }

    cartController.updateIndicators(activeView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cartController = initCart({
    onCartChanged: () => {
      cartController.updateIndicators(activeView);
      if (menuController) {
        menuController.render();
      }
      if (activeView === 'checkout' && checkoutController) {
        checkoutController.renderCheckout();
      }
    },
    onNavigate: navigateTo
  });

  menuController = initMenu({
    getCartQuantity: (menuItemId) => cartController.getQuantity(menuItemId),
    onUpdateQuantity: async (menuItemId, quantity, notifyOnAdd) => {
      await cartController.setItemQuantity(menuItemId, quantity, notifyOnAdd);
    }
  });

  checkoutController = initCheckoutAndOrders({
    getStudent: () => currentStudent,
    getCartState: () => cartController.getState(),
    onOrderCompleted: async () => {
      await cartController.loadCart();
      await checkoutController.loadOrders();
    },
    onNavigate: navigateTo
  });

  const authController = initAuth({
    onAuthenticated: async (student) => {
      setAuthenticatedUI(student);
      await Promise.all([menuController.loadMenu(), cartController.loadCart()]);
      navigateTo('menu');
    }
  });

  navButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.view;
      if (target) navigateTo(target);
    });
  });

  document.getElementById('brand-home-link').addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('menu');
  });

  document.getElementById('btn-logout').addEventListener('click', async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch (_) {
      // Proceed to clear local UI state even if session already expired
    }
    cartController.resetLocal();
    authController.resetToLogin();
    setUnauthenticatedUI();
    showToast('You have been logged out safely.', 'info');
  });

  // Initial session check on load
  try {
    const me = await apiRequest('/api/auth/me');
    if (me.student) {
      setAuthenticatedUI(me.student);
      await Promise.all([menuController.loadMenu(), cartController.loadCart()]);
      navigateTo('menu');
    } else {
      setUnauthenticatedUI();
    }
  } catch (_) {
    setUnauthenticatedUI();
  } finally {
    bootLoader.classList.add('hidden');
  }
});
