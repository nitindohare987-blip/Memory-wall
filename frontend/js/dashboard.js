/**
 * Memory Wall 2.0 — Personal Dashboard (dashboard.html)
 */
(function () {
  const { escHtml, formatDate, initials, toast, setButtonLoading, renderMasonrySkeletons, renderMemoryCardHtml } = window.MW_UI;

  const state = {
    visibility: 'all',
    search: '',
    memories: [],
  };

  let gridEl, emptyEl, recentEl;

  function renderProfile(profile, stats) {
    const avatarEl = document.getElementById('profile-avatar');
    if (profile.avatar) {
      avatarEl.innerHTML = `<img src="${escHtml(profile.avatar)}" alt="${escHtml(profile.name)}">`;
    } else {
      avatarEl.textContent = initials(profile.name);
    }

    document.getElementById('profile-name').textContent = profile.name;
    document.getElementById('profile-handle').textContent = `@${profile.username} · Joined ${formatDate(profile.createdAt)}`;
    document.getElementById('profile-bio').textContent =
      profile.bio || 'Add a short bio to personalize your Memory Wall profile.';

    document.getElementById('stat-memories').textContent = String(stats.totalMemories || 0);
    document.getElementById('stat-memories-sub').textContent =
      `${stats.publicMemories || 0} public · ${stats.privateMemories || 0} private`;
    document.getElementById('stat-albums').textContent = String(stats.totalAlbums || 0);
    document.getElementById('stat-likes').textContent = String(stats.totalLikesReceived || 0);
    document.getElementById('stat-public').textContent = String(stats.publicMemories || 0);
  }

  function renderRecent(recentMemories) {
    const section = document.getElementById('recent-section');
    if (!recentMemories || recentMemories.length === 0) {
      section.classList.add('hidden');
      return;
    }
    section.classList.remove('hidden');
    recentEl.innerHTML = recentMemories
      .map(
        (m) => `
      <div class="recent-tile" data-recent-id="${escHtml(m.id)}">
        <div class="recent-tile-img">
          <img src="${escHtml(m.imageUrl)}" alt="${escHtml(m.title)}" loading="lazy">
        </div>
        <div class="recent-tile-body">
          <div class="recent-tile-title">${escHtml(m.title)}</div>
          <div class="recent-tile-meta">${m.isPublic ? 'Public' : 'Private'} · ${escHtml(formatDate(m.createdAt))}</div>
        </div>
      </div>`
      )
      .join('');

    recentEl.querySelectorAll('.recent-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        window.MW_LIGHTBOX.open(tile.dataset.recentId, { onChange: refreshAll });
      });
    });
  }

  async function loadDashboard() {
    try {
      const res = await window.MW_API.get('/dashboard');
      window.MW_AUTH.setSession(window.MW_AUTH.getToken(), res.profile);
      window.MW_AUTH.renderNavbar('dashboard');
      renderProfile(res.profile, res.stats);
      renderRecent(res.recentMemories);
    } catch (err) {
      if (err.status === 401) {
        window.location.href = 'login.html?next=dashboard.html';
        return;
      }
      toast(err.message, 'error');
    }
  }

  async function loadMyMemories() {
    emptyEl.classList.add('hidden');
    renderMasonrySkeletons(gridEl, 6);

    const params = new URLSearchParams({ limit: '40' });
    if (state.visibility !== 'all') params.set('visibility', state.visibility);
    if (state.search) params.set('search', state.search);

    try {
      const res = await window.MW_API.get(`/memories/mine?${params.toString()}`);
      state.memories = res.memories || [];

      if (state.memories.length === 0) {
        gridEl.innerHTML = '';
        emptyEl.classList.remove('hidden');
        return;
      }

      emptyEl.classList.add('hidden');
      gridEl.innerHTML = state.memories
        .map((m) => renderMemoryCardHtml(m, { showVisibility: true }))
        .join('');

      gridEl.querySelectorAll('.memory-card').forEach((card) => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('.like-btn, .card-owner-actions')) return;
          const mem = state.memories.find((m) => String(m.id) === String(card.dataset.memoryId));
          if (mem) {
            window.MW_LIGHTBOX.open(mem, { onChange: refreshAll });
          }
        });
      });

      window.MW_UI.bindOwnerCardActions(gridEl, () => state.memories, {
        onChanged: refreshAll,
      });

      gridEl.querySelectorAll('.like-btn').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const id = btn.dataset.likeId;
          try {
            const likeRes = await window.MW_API.post(`/memories/${id}/like`);
            btn.classList.toggle('liked', likeRes.isLiked);
            btn.querySelector('span:first-child').textContent = likeRes.isLiked ? '♥' : '♡';
            btn.querySelector('.like-count').textContent = String(likeRes.likesCount);
            loadDashboard();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      gridEl.innerHTML = '';
      toast(err.message, 'error');
    }
  }

  function initProfileModal() {
    const backdrop = document.getElementById('profile-modal');
    const form = document.getElementById('profile-form');
    const errBox = document.getElementById('profile-error');
    const submitBtn = document.getElementById('profile-submit');

    const open = () => {
      const user = window.MW_AUTH.getCachedUser();
      if (!user) return;
      errBox.classList.remove('show');
      document.getElementById('pf-name').value = user.name || '';
      document.getElementById('pf-bio').value = user.bio || '';
      document.getElementById('pf-avatar').value = '';
      backdrop.classList.add('open');
    };

    const close = () => backdrop.classList.remove('open');

    document.getElementById('edit-profile-btn').addEventListener('click', open);
    backdrop.querySelectorAll('[data-pf-close]').forEach((b) => b.addEventListener('click', close));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.classList.remove('show');

      const fd = new FormData();
      fd.append('name', document.getElementById('pf-name').value.trim());
      fd.append('bio', document.getElementById('pf-bio').value.trim());
      const file = document.getElementById('pf-avatar').files[0];
      if (file) fd.append('avatar', file);

      setButtonLoading(submitBtn, true, 'Saving...');
      try {
        const res = await window.MW_API.put('/auth/profile', fd);
        window.MW_AUTH.setSession(window.MW_AUTH.getToken(), res.user);
        toast('Profile updated.', 'success');
        close();
        loadDashboard();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.add('show');
      } finally {
        setButtonLoading(submitBtn, false);
      }
    });
  }

  function refreshAll() {
    loadDashboard();
    loadMyMemories();
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!window.MW_AUTH.requireAuth()) return;
    window.MW_AUTH.renderNavbar('dashboard');

    gridEl = document.getElementById('my-memories-grid');
    emptyEl = document.getElementById('my-memories-empty');
    recentEl = document.getElementById('recent-strip');

    document.getElementById('dash-upload-btn').addEventListener('click', () => {
      window.MW_MEMORY_MODAL.openCreate({ onSaved: refreshAll });
    });
    document.getElementById('empty-upload-btn').addEventListener('click', () => {
      window.MW_MEMORY_MODAL.openCreate({ onSaved: refreshAll });
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.visibility = btn.dataset.vis;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        loadMyMemories();
      });
    });

    const searchInput = document.getElementById('my-search-input');
    let timer = null;
    searchInput.addEventListener('input', () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        state.search = searchInput.value.trim();
        loadMyMemories();
      }, 300);
    });

    initProfileModal();
    document.addEventListener('mw:memory-changed', refreshAll);

    refreshAll();

    // Auto-open upload modal if redirected with ?upload=1
    if (new URLSearchParams(window.location.search).get('upload') === '1') {
      window.MW_MEMORY_MODAL.openCreate({ onSaved: refreshAll });
    }
  });
})();
