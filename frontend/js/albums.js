/**
 * Memory Wall 2.0 — Albums Management (albums.html)
 */
(function () {
  const { CATEGORIES } = window.MW_CONFIG;
  const { escHtml, toast, setButtonLoading, showConfirm, renderMemoryCardHtml } = window.MW_UI;

  const state = {
    category: 'All',
    albums: [],
    activeAlbum: null,
    activeMemories: [],
  };

  let listView, detailView, albumsGrid, albumsEmpty, detailGrid, detailEmpty;

  function renderCategoryChips() {
    const container = document.getElementById('album-category-chips');
    const items = ['All', ...CATEGORIES];
    container.innerHTML = items
      .map(
        (cat) =>
          `<button type="button" class="chip ${cat === state.category ? 'active' : ''}" data-cat="${escHtml(cat)}">${escHtml(cat)}</button>`
      )
      .join('');

    container.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.category = btn.dataset.cat;
        container.querySelectorAll('.chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        loadAlbums();
      });
    });

    const select = document.getElementById('album-category-input');
    select.innerHTML = CATEGORIES.map((c) => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join('');
  }

  function renderCoverHtml(previews) {
    const imgs = (previews || []).filter(Boolean).slice(0, 3);
    if (imgs.length === 0) {
      return `
        <div class="album-cover">
          <div class="album-cover-empty">
            <span style="font-size:1.6rem;">🗂️</span>
            <span>No photos yet</span>
          </div>
        </div>`;
    }
    const cls = imgs.length === 1 ? 'single' : imgs.length === 2 ? 'double' : 'triple';
    return `
      <div class="album-cover ${cls}">
        ${imgs.map((url) => `<img src="${escHtml(url)}" alt="Album preview" loading="lazy">`).join('')}
      </div>`;
  }

  async function loadAlbums() {
    albumsEmpty.classList.add('hidden');
    albumsGrid.innerHTML = Array.from({ length: 4 })
      .map(
        () => `<div class="skeleton-card"><div class="skeleton" style="height:180px;"></div><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line short"></div></div>`
      )
      .join('');

    const qs = state.category !== 'All' ? `?category=${encodeURIComponent(state.category)}` : '';
    try {
      const res = await window.MW_API.get(`/albums${qs}`);
      state.albums = res.albums || [];

      if (state.albums.length === 0) {
        albumsGrid.innerHTML = '';
        albumsEmpty.classList.remove('hidden');
        return;
      }

      albumsEmpty.classList.add('hidden');
      albumsGrid.innerHTML = state.albums
        .map(
          (a) => `
        <article class="album-card" data-album-id="${escHtml(a.id)}">
          ${renderCoverHtml(a.previews?.length ? a.previews : a.coverImage ? [a.coverImage] : [])}
          <div class="album-body">
            <div class="album-meta-top">
              <span class="pill pill-accent">${escHtml(a.category)}</span>
              <span class="album-count">${a.memoryCount} ${a.memoryCount === 1 ? 'memory' : 'memories'}</span>
            </div>
            <h3 class="album-title">${escHtml(a.title)}</h3>
            ${a.description ? `<p class="album-desc">${escHtml(a.description)}</p>` : '<p class="album-desc text-muted">Curated collection</p>'}
            <div class="album-footer">
              <button type="button" class="btn btn-danger btn-sm" data-del-album="${escHtml(a.id)}">Delete</button>
            </div>
          </div>
        </article>`
        )
        .join('');

      albumsGrid.querySelectorAll('.album-card').forEach((card) => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('[data-del-album]')) return;
          openAlbumDetail(card.dataset.albumId);
        });
      });

      albumsGrid.querySelectorAll('[data-del-album]').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await deleteAlbum(btn.dataset.delAlbum);
        });
      });
    } catch (err) {
      albumsGrid.innerHTML = '';
      if (err.status === 401) {
        window.location.href = 'login.html?next=albums.html';
        return;
      }
      toast(err.message, 'error');
    }
  }

  async function openAlbumDetail(albumId) {
    listView.classList.add('hidden');
    detailView.classList.remove('hidden');
    detailEmpty.classList.add('hidden');
    detailGrid.innerHTML = '';

    try {
      const res = await window.MW_API.get(`/albums/${albumId}`);
      state.activeAlbum = res.album;
      state.activeMemories = res.memories || [];

      document.getElementById('detail-category').textContent = res.album.category;
      document.getElementById('detail-title').textContent = res.album.title;
      document.getElementById('detail-desc').textContent = res.album.description || 'Your organized collection of moments.';
      document.getElementById('detail-count').textContent =
        `${state.activeMemories.length} ${state.activeMemories.length === 1 ? 'memory' : 'memories'}`;

      if (state.activeMemories.length === 0) {
        detailEmpty.classList.remove('hidden');
        return;
      }

      detailGrid.innerHTML = state.activeMemories
        .map((m) => renderMemoryCardHtml(m, { showVisibility: true, showRemoveFromAlbum: true }))
        .join('');

      detailGrid.querySelectorAll('.memory-card').forEach((card) => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('.like-btn, .card-owner-actions')) return;
          const mem = state.activeMemories.find((m) => String(m.id) === String(card.dataset.memoryId));
          if (mem) {
            window.MW_LIGHTBOX.open(mem, { onChange: () => openAlbumDetail(albumId) });
          }
        });
      });

      window.MW_UI.bindOwnerCardActions(detailGrid, () => state.activeMemories, {
        onChanged: () => openAlbumDetail(albumId),
      });

      detailGrid.querySelectorAll('[data-remove-mem]').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          setButtonLoading(btn, true, '...');
          try {
            await window.MW_API.del(`/albums/${albumId}/memories/${btn.dataset.removeMem}`);
            toast('Removed from album.', 'success');
            openAlbumDetail(albumId);
          } catch (err) {
            toast(err.message, 'error');
            setButtonLoading(btn, false);
          }
        });
      });
    } catch (err) {
      toast(err.message, 'error');
      showListView();
    }
  }

  function showListView() {
    state.activeAlbum = null;
    detailView.classList.add('hidden');
    listView.classList.remove('hidden');
    loadAlbums();
  }

  async function deleteAlbum(albumId) {
    const ok = await showConfirm({
      title: 'Delete this album?',
      message: 'Only the album folder is deleted. Your photos remain safely stored in your library.',
      confirmText: 'Delete album',
    });
    if (!ok) return;

    try {
      await window.MW_API.del(`/albums/${albumId}`);
      toast('Album deleted.', 'success');
      if (state.activeAlbum && String(state.activeAlbum.id) === String(albumId)) {
        showListView();
      } else {
        loadAlbums();
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function initCreateAlbumModal() {
    const backdrop = document.getElementById('album-modal');
    const form = document.getElementById('album-form');
    const errBox = document.getElementById('album-error');
    const submitBtn = document.getElementById('album-submit');

    const open = () => {
      errBox.classList.remove('show');
      form.reset();
      backdrop.classList.add('open');
      document.getElementById('album-title-input').focus();
    };
    const close = () => backdrop.classList.remove('open');

    document.getElementById('new-album-btn').addEventListener('click', open);
    document.getElementById('empty-album-btn').addEventListener('click', open);
    backdrop.querySelectorAll('[data-am-close]').forEach((b) => b.addEventListener('click', close));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.classList.remove('show');

      const title = document.getElementById('album-title-input').value.trim();
      const description = document.getElementById('album-desc-input').value.trim();
      const category = document.getElementById('album-category-input').value;

      if (title.length < 2) {
        errBox.textContent = 'Please enter an album title (at least 2 characters).';
        errBox.classList.add('show');
        return;
      }

      setButtonLoading(submitBtn, true, 'Creating...');
      try {
        await window.MW_API.post('/albums', { title, description, category });
        toast('Album created!', 'success');
        close();
        loadAlbums();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.add('show');
      } finally {
        setButtonLoading(submitBtn, false);
      }
    });
  }

  function initPickerModal() {
    const backdrop = document.getElementById('picker-modal');
    const grid = document.getElementById('picker-grid');
    const emptyMsg = document.getElementById('picker-empty');

    const close = () => backdrop.classList.remove('open');
    backdrop.querySelectorAll('[data-pk-close]').forEach((b) => b.addEventListener('click', close));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    document.getElementById('add-existing-btn').addEventListener('click', async () => {
      if (!state.activeAlbum) return;
      backdrop.classList.add('open');
      grid.innerHTML = '<div class="text-muted" style="font-size:0.88rem;">Loading your memories...</div>';
      emptyMsg.classList.add('hidden');

      try {
        const res = await window.MW_API.get('/memories/mine?limit=50');
        const currentIds = new Set(state.activeMemories.map((m) => String(m.id)));
        const available = (res.memories || []).filter((m) => !currentIds.has(String(m.id)));

        if (available.length === 0) {
          grid.innerHTML = '';
          emptyMsg.classList.remove('hidden');
          return;
        }

        grid.innerHTML = available
          .map(
            (m) => `
          <div class="picker-item" data-pick-id="${escHtml(m.id)}" title="Add to ${escHtml(state.activeAlbum.title)}">
            <img src="${escHtml(m.imageUrl)}" alt="${escHtml(m.title)}">
            <div class="picker-item-title">${escHtml(m.title)}</div>
          </div>`
          )
          .join('');

        grid.querySelectorAll('.picker-item').forEach((item) => {
          item.addEventListener('click', async () => {
            try {
              await window.MW_API.post(`/albums/${state.activeAlbum.id}/memories`, {
                memoryId: item.dataset.pickId,
              });
              toast('Added to album!', 'success');
              close();
              openAlbumDetail(state.activeAlbum.id);
            } catch (err) {
              toast(err.message, 'error');
            }
          });
        });
      } catch (err) {
        toast(err.message, 'error');
        close();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!window.MW_AUTH.requireAuth()) return;
    window.MW_AUTH.renderNavbar('albums');

    listView = document.getElementById('albums-list-view');
    detailView = document.getElementById('album-detail-view');
    albumsGrid = document.getElementById('albums-grid');
    albumsEmpty = document.getElementById('albums-empty');
    detailGrid = document.getElementById('detail-grid');
    detailEmpty = document.getElementById('detail-empty');

    document.getElementById('back-to-albums').addEventListener('click', showListView);
    document.getElementById('detail-delete-btn').addEventListener('click', () => {
      if (state.activeAlbum) deleteAlbum(state.activeAlbum.id);
    });
    document.getElementById('detail-upload-btn').addEventListener('click', () => {
      if (!state.activeAlbum) return;
      window.MW_MEMORY_MODAL.openCreate({
        defaultAlbumId: state.activeAlbum.id,
        onSaved: () => openAlbumDetail(state.activeAlbum.id),
      });
    });

    renderCategoryChips();
    initCreateAlbumModal();
    initPickerModal();
    document.addEventListener('mw:memory-changed', () => {
      if (state.activeAlbum) openAlbumDetail(state.activeAlbum.id);
      else loadAlbums();
    });

    loadAlbums();
  });
})();
