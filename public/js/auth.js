import { apiRequest } from './api.js';
import { setButtonLoading, showToast } from './ui.js';

export function initAuth({ onAuthenticated }) {
  const loginForm = document.getElementById('login-form');
  const signupForm = document.getElementById('signup-form');
  const forgotForm = document.getElementById('forgot-form');

  const loginError = document.getElementById('login-error');
  const signupError = document.getElementById('signup-error');
  const forgotError = document.getElementById('forgot-error');

  const btnShowSignup = document.getElementById('btn-show-signup');
  const btnShowForgot = document.getElementById('btn-show-forgot');
  const btnBackLoginSignup = document.getElementById('btn-back-login-from-signup');
  const btnBackLoginForgot = document.getElementById('btn-back-login-from-forgot');

  function showForm(target) {
    [loginForm, signupForm, forgotForm].forEach((f) => f.classList.add('hidden'));
    [loginError, signupError, forgotError].forEach((el) => {
      el.textContent = '';
      el.classList.add('hidden');
    });
    target.classList.remove('hidden');
  }

  function showFormError(el, message) {
    el.textContent = message;
    el.classList.remove('hidden');
  }

  btnShowSignup.addEventListener('click', () => showForm(signupForm));
  btnShowForgot.addEventListener('click', () => showForm(forgotForm));
  btnBackLoginSignup.addEventListener('click', () => showForm(loginForm));
  btnBackLoginForgot.addEventListener('click', () => showForm(loginForm));

  document.querySelectorAll('.toggle-pass-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-target');
      const input = document.getElementById(targetId);
      if (!input) return;
      input.type = input.type === 'password' ? 'text' : 'password';
    });
  });

  // Login Submit
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.classList.add('hidden');

    const studentName = document.getElementById('login-name').value.trim();
    const rollNumber = document.getElementById('login-roll').value.trim();
    const password = document.getElementById('login-password').value;

    if (!studentName || !rollNumber || !password) {
      showFormError(loginError, 'Please fill in Student Name, Roll Number, and Password.');
      return;
    }

    const submitBtn = document.getElementById('btn-login-submit');
    setButtonLoading(submitBtn, true, 'Signing in...');

    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { studentName, rollNumber, password }
      });
      showToast(`Welcome back, ${data.student.studentName}!`, 'success');
      loginForm.reset();
      onAuthenticated(data.student);
    } catch (err) {
      showFormError(loginError, err.message);
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  // Signup Submit
  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    signupError.classList.add('hidden');

    const payload = {
      studentName: document.getElementById('signup-name').value.trim(),
      rollNumber: document.getElementById('signup-roll').value.trim(),
      department: document.getElementById('signup-dept').value.trim(),
      yearOfStudy: document.getElementById('signup-year').value.trim(),
      mobileNumber: document.getElementById('signup-mobile').value.trim(),
      password: document.getElementById('signup-password').value,
      confirmPassword: document.getElementById('signup-confirm').value
    };

    if (
      !payload.studentName ||
      !payload.rollNumber ||
      !payload.department ||
      !payload.yearOfStudy ||
      !payload.mobileNumber ||
      !payload.password ||
      !payload.confirmPassword
    ) {
      showFormError(signupError, 'All 7 registration fields are required.');
      return;
    }

    if (!/^\d{10}$/.test(payload.mobileNumber)) {
      showFormError(signupError, 'Please enter a valid 10-digit Mobile Number.');
      return;
    }

    if (payload.password.length < 6) {
      showFormError(signupError, 'Password must be at least 6 characters.');
      return;
    }

    if (payload.password !== payload.confirmPassword) {
      showFormError(signupError, 'Passwords do not match.');
      return;
    }

    const submitBtn = document.getElementById('btn-signup-submit');
    setButtonLoading(submitBtn, true, 'Creating account...');

    try {
      const data = await apiRequest('/api/auth/signup', {
        method: 'POST',
        body: payload
      });
      showToast('Account created! Welcome to Campus Bites.', 'success');
      signupForm.reset();
      showForm(loginForm);
      onAuthenticated(data.student);
    } catch (err) {
      showFormError(signupError, err.message);
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  // Forgot Password Submit
  forgotForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    forgotError.classList.add('hidden');

    const payload = {
      rollNumber: document.getElementById('forgot-roll').value.trim(),
      mobileNumber: document.getElementById('forgot-mobile').value.trim(),
      newPassword: document.getElementById('forgot-new-password').value,
      confirmPassword: document.getElementById('forgot-confirm-password').value
    };

    if (!payload.rollNumber || !payload.mobileNumber || !payload.newPassword || !payload.confirmPassword) {
      showFormError(forgotError, 'Please complete all fields to reset your password.');
      return;
    }

    if (payload.newPassword.length < 6) {
      showFormError(forgotError, 'New password must be at least 6 characters.');
      return;
    }

    if (payload.newPassword !== payload.confirmPassword) {
      showFormError(forgotError, 'New passwords do not match.');
      return;
    }

    const submitBtn = document.getElementById('btn-forgot-submit');
    setButtonLoading(submitBtn, true, 'Updating...');

    try {
      const data = await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: payload
      });
      showToast(data.message || 'Password updated! Please log in.', 'success');
      forgotForm.reset();
      showForm(loginForm);
    } catch (err) {
      showFormError(forgotError, err.message);
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  return {
    resetToLogin: () => showForm(loginForm)
  };
}
