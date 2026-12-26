/**
 * Memory Wall 2.0 — Session, Auth State & Navbar Renderer
 */
(function () {
  const { TOKEN_KEY, USER_KEY } = window.MW_CONFIG;
  const { escHtml, renderAvatarHtml, toast } = window.MW_UI;

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function getCachedUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function setSession(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function isLoggedIn() {
    return Boolean(getToken() && getCachedUser());
  }

  async function refreshUser() {
    if (!getToken()) return null;
    try {
      const res = await window.MW_API.get('/auth/me');
      if (res?.user) {
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
        return res.user;
      }
      return null;
    } catch (err) {
      if (err.status === 401) clearSession();
      return null;
    }
  }

  async function logout() {
    try {
      await window.MW_API.post('/auth/logout');
    } catch (_) {
      // Clear local session regardless
    }
    clearSession();
    toast('Signed out successfully.', 'success');
    window.setTimeout(() => {
      window.location.href = 'index.html';
    }, 280);
  }

  function requireAuth() {
    if (!getToken()) {
      const next = encodeURIComponent(window.location.pathname.split('/').pop() || 'dashboard.html');
      window.location.href = `login.html?next=${next}`;
      return false;
    }
    return true;
  }

  function renderNavbar(activePage = 'explore') {
    const mount = document.getElementById('navbar-mount');
    if (!mount) return;

    const user = getCachedUser();
    const loggedIn = Boolean(getToken() && user);

    const desktopLinks = `
      <a href="index.html" class="nav-link ${activePage === 'explore' ? 'active' : ''}">Explore</a>
      ${loggedIn ? `<a href="dashboard.html" class="nav-link ${activePage === 'dashboard' ? 'active' : ''}">My Wall</a>` : ''}
      ${loggedIn ? `<a href="albums.html" class="nav-link ${activePage === 'albums' ? 'active' : ''}">Albums</a>` : ''}
    `;

    const desktopActions = loggedIn
      ? `
        <button type="button" class="btn btn-primary btn-sm desktop-only" data-open-upload>+ Add Memory</button>
        <a href="dashboard.html" class="nav-avatar-btn desktop-only" title="My Dashboard">
          ${renderAvatarHtml(user)}
          <span>${escHtml((user.name || user.username).split(' ')[0])}</span>
        </a>
        <button type="button" class="btn btn-ghost btn-sm desktop-only" data-logout-btn>Log out</button>
      `
      : `
        <a href="login.html" class="btn btn-ghost btn-sm desktop-only">Sign in</a>
        <a href="register.html" class="btn btn-dark btn-sm desktop-only">Create account</a>
      `;

    const mobileActions = loggedIn
      ? `
        <button type="button" class="btn btn-primary btn-block" data-open-upload>+ Add Memory</button>
        <button type="button" class="btn btn-secondary btn-block" data-logout-btn>Log out</button>
      `
      : `
        <a href="login.html" class="btn btn-secondary btn-block">Sign in</a>
        <a href="register.html" class="btn btn-dark btn-block">Create account</a>
      `;

    mount.innerHTML = `
      <nav class="navbar" aria-label="Primary navigation">
        <div class="container nav-inner">
          <a href="index.html" class="brand">
            <img src="assets/favicon.svg" alt="" class="brand-mark">
            <span>Memory Wall</span>
            <span class="brand-badge">2.0</span>
          </a>
          <div class="nav-links">${desktopLinks}</div>
          <div class="nav-actions">
            ${desktopActions}
            <button type="button" class="nav-toggle" id="nav-toggle-btn" aria-label="Toggle menu" aria-expanded="false">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <line x1="4" y1="7" x2="20" y2="7"></line>
                <line x1="4" y1="12" x2="20" y2="12"></line>
                <line x1="4" y1="17" x2="20" y2="17"></line>
              </svg>
            </button>
          </div>
        </div>
        <div class="mobile-menu" id="mobile-menu">
          ${desktopLinks}
          <div class="mobile-menu-actions">${mobileActions}</div>
        </div>
      </nav>
    `;

    const toggleBtn = document.getElementById('nav-toggle-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    if (toggleBtn && mobileMenu) {
      toggleBtn.addEventListener('click', () => {
        const isOpen = mobileMenu.classList.toggle('open');
        toggleBtn.setAttribute('aria-expanded', String(isOpen));
      });
    }

    mount.querySelectorAll('[data-logout-btn]').forEach((btn) => {
      btn.addEventListener('click', logout);
    });

    mount.querySelectorAll('[data-open-upload]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (mobileMenu) mobileMenu.classList.remove('open');
        if (window.MW_MEMORY_MODAL) {
          window.MW_MEMORY_MODAL.openCreate();
        } else {
          window.location.href = 'dashboard.html?upload=1';
        }
      });
    });
  }

  // Bind login.html & register.html forms when present
  function initAuthForms() {
    document.querySelectorAll('.password-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = btn.parentElement.querySelector('input');
        if (!input) return;
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        btn.textContent = showing ? 'Show' : 'Hide';
      });
    });

    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      if (isLoggedIn()) {
        window.location.href = 'dashboard.html';
        return;
      }

      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('auth-error');
        const submitBtn = document.getElementById('auth-submit');
        errBox.classList.remove('show');

        const identifier = document.getElementById('identifier').value.trim();
        const password = document.getElementById('password').value;

        if (!identifier || !password) {
          errBox.textContent = 'Please enter your email or username and password.';
          errBox.classList.add('show');
          return;
        }

        window.MW_UI.setButtonLoading(submitBtn, true, 'Signing in...');
        try {
          const data = await window.MW_API.post('/auth/login', { identifier, password });
          setSession(data.token, data.user);
          toast(`Welcome back, ${data.user.name.split(' ')[0]}!`, 'success');
          const params = new URLSearchParams(window.location.search);
          const next = params.get('next');
          const safeNext = next && /^[a-z0-9_-]+\.html$/i.test(next) ? next : 'dashboard.html';
          window.setTimeout(() => {
            window.location.href = safeNext;
          }, 260);
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.add('show');
          window.MW_UI.setButtonLoading(submitBtn, false);
        }
      });
    }

    const registerForm = document.getElementById('register-form');
    if (registerForm) {
      if (isLoggedIn()) {
        window.location.href = 'dashboard.html';
        return;
      }

      registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('auth-error');
        const submitBtn = document.getElementById('auth-submit');
        errBox.classList.remove('show');

        const name = document.getElementById('name').value.trim();
        const username = document.getElementById('username').value.trim();
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        if (!name || !username || !email || password.length < 6) {
          errBox.textContent = 'Please fill all fields. Password must be at least 6 characters.';
          errBox.classList.add('show');
          return;
        }

        window.MW_UI.setButtonLoading(submitBtn, true, 'Creating account...');
        try {
          const data = await window.MW_API.post('/auth/register', { name, username, email, password });
          setSession(data.token, data.user);
          toast('Welcome to Memory Wall!', 'success');
          window.setTimeout(() => {
            window.location.href = 'dashboard.html';
          }, 280);
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.add('show');
          window.MW_UI.setButtonLoading(submitBtn, false);
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', initAuthForms);

  window.MW_AUTH = {
    getToken,
    getCachedUser,
    setSession,
    clearSession,
    isLoggedIn,
    refreshUser,
    logout,
    requireAuth,
    renderNavbar,
  };
})();
