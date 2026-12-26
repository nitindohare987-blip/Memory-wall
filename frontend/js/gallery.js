/**
 * Memory Wall 2.0 — Public Explore Gallery (index.html)
 */
(function () {
  const { CATEGORIES } = window.MW_CONFIG;
  const { escHtml, toast, renderMasonrySkeletons, renderMemoryCardHtml } = window.MW_UI;

  const state = {
    category: 'All',
    search: '',
    sort: 'newest',
    page: 1,
    memories: [],
    hasMore: false,
    loading: false,
  };

  let gridEl, emptyEl, errorEl, countEl, loadMoreWrap, loadMoreBtn;

  function renderChips() {
    const container = document.getElementById('category-chips');
    if (!container) return;
    const items = ['All', ...CATEGORIES];
    container.innerHTML = items
      .map(
        (cat) =>
          `<button type="button" class="chip ${cat === state.category ? 'active' : ''}" data-cat="${escHtml(cat)}">${escHtml(cat)}</button>`
      )
      .join('');

    container.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.category === btn.dataset.cat) return;
        state.category = btn.dataset.cat;
        container.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        btn.classList.add('active');
        fetchMemories(true);
      });
    });
  }

  async function fetchMemories(reset = true) {
    if (state.loading) return;
    state.loading = true;

    if (reset) {
      state.page = 1;
      state.memories = [];
      emptyEl.classList.add('hidden');
      errorEl.classList.add('hidden');
      loadMoreWrap.classList.add('hidden');
      renderMasonrySkeletons(gridEl, 8);
    }

    const params = new URLSearchParams({
      page: String(state.page),
      limit: '16',
      sort: state.sort,
    });
    if (state.category !== 'All') params.set('category', state.category);
    if (state.search) params.set('search', state.search);

    try {
      const res = await window.MW_API.get(`/memories/public?${params.toString()}`);
      const batch = res.memories || [];
      state.memories = reset ? batch : state.memories.concat(batch);
      state.hasMore = Boolean(res.pagination?.hasMore);
      const total = res.pagination?.total ?? state.memories.length;

      countEl.textContent =
        total === 0
          ? 'No public memories match yet'
          : `Showing ${state.memories.length} of ${total} public ${total === 1 ? 'memory' : 'memories'}`;

      if (state.memories.length === 0) {
        gridEl.innerHTML = '';
        emptyEl.classList.remove('hidden');
        loadMoreWrap.classList.add('hidden');
      } else {
        emptyEl.classList.add('hidden');
        gridEl.innerHTML = state.memories.map((m) => renderMemoryCardHtml(m)).join('');
        bindCardEvents();
        loadMoreWrap.classList.toggle('hidden', !state.hasMore);
      }
    } catch (err) {
      if (reset) gridEl.innerHTML = '';
      errorEl.classList.remove('hidden');
      document.getElementById('gallery-error-msg').textContent = err.message;
      countEl.textContent = 'Could not load gallery';
    } finally {
      state.loading = false;
      window.MW_UI.setButtonLoading(loadMoreBtn, false);
    }
  }

  function bindCardEvents() {
    gridEl.querySelectorAll('.memory-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.like-btn, .card-owner-actions')) return;
        const id = card.dataset.memoryId;
        const mem = state.memories.find((m) => String(m.id) === String(id));
        if (mem) {
          window.MW_LIGHTBOX.open(mem, { onChange: () => fetchMemories(true) });
        }
      });
    });

    window.MW_UI.bindOwnerCardActions(gridEl, () => state.memories, {
      onChanged: () => fetchMemories(true),
    });

    gridEl.querySelectorAll('.like-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!window.MW_AUTH.isLoggedIn()) {
          toast('Sign in to like memories.', 'info');
          window.setTimeout(() => (window.location.href = 'login.html'), 600);
          return;
        }
        const id = btn.dataset.likeId;
        try {
          const res = await window.MW_API.post(`/memories/${id}/like`);
          updateCardLikeState(id, res.isLiked, res.likesCount);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  function updateCardLikeState(id, isLiked, likesCount) {
    const target = state.memories.find((m) => String(m.id) === String(id));
    if (target) {
      target.isLiked = isLiked;
      target.likesCount = likesCount;
    }
    const card = gridEl.querySelector(`[data-memory-id="${id}"]`);
    if (!card) return;
    const btn = card.querySelector('.like-btn');
    btn.classList.toggle('liked', isLiked);
    btn.querySelector('span:first-child').textContent = isLiked ? '♥' : '♡';
    btn.querySelector('.like-count').textContent = String(likesCount);
  }

  function initHeroButtons() {
    const ctaPrimary = document.getElementById('hero-cta-primary');
    const emptyBtn = document.getElementById('empty-cta-btn');

    const handleUploadClick = (e) => {
      e.preventDefault();
      if (window.MW_AUTH.isLoggedIn()) {
        window.MW_MEMORY_MODAL.openCreate({ onSaved: () => fetchMemories(true) });
      } else {
        window.location.href = 'register.html';
      }
    };

    if (ctaPrimary) {
      if (window.MW_AUTH.isLoggedIn()) {
        ctaPrimary.textContent = '+ Upload a Memory';
        ctaPrimary.href = '#';
        ctaPrimary.addEventListener('click', handleUploadClick);
      } else {
        ctaPrimary.textContent = 'Start your wall — free';
        ctaPrimary.href = 'register.html';
      }
    }

    if (emptyBtn) {
      emptyBtn.textContent = window.MW_AUTH.isLoggedIn() ? '+ Add the first memory' : 'Create account to share';
      emptyBtn.addEventListener('click', handleUploadClick);
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    window.MW_AUTH.renderNavbar('explore');
    if (window.MW_AUTH.getToken()) {
      await window.MW_AUTH.refreshUser();
      window.MW_AUTH.renderNavbar('explore');
    }

    gridEl = document.getElementById('gallery-grid');
    emptyEl = document.getElementById('gallery-empty');
    errorEl = document.getElementById('gallery-error');
    countEl = document.getElementById('results-count');
    loadMoreWrap = document.getElementById('load-more-wrap');
    loadMoreBtn = document.getElementById('load-more-btn');

    renderChips();
    initHeroButtons();

    const searchInput = document.getElementById('search-input');
    let searchTimer = null;
    searchInput.addEventListener('input', () => {
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(() => {
        state.search = searchInput.value.trim();
        fetchMemories(true);
      }, 320);
    });

    document.getElementById('sort-select').addEventListener('change', (e) => {
      state.sort = e.target.value;
      fetchMemories(true);
    });

    document.getElementById('retry-btn').addEventListener('click', () => fetchMemories(true));

    loadMoreBtn.addEventListener('click', () => {
      state.page += 1;
      window.MW_UI.setButtonLoading(loadMoreBtn, true, 'Loading...');
      fetchMemories(false);
    });

    document.addEventListener('mw:like-changed', (e) => {
      updateCardLikeState(e.detail.id, e.detail.isLiked, e.detail.likesCount);
    });
    document.addEventListener('mw:memory-changed', () => fetchMemories(true));

    fetchMemories(true);
  });
})();
