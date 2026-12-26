/**
 * Memory Wall 2.0 — Lightbox Detail Modal
 * Shows high-resolution memory, metadata, like toggle, owner actions & comments.
 */
(function () {
  const { escHtml, formatDate, timeAgo, renderAvatarHtml, toast } = window.MW_UI;

  let backdrop = null;
  let activeMemory = null;
  let onChangeCallback = null;

  function ensureLightbox() {
    if (backdrop) return backdrop;

    backdrop = document.createElement('div');
    backdrop.id = 'lightbox-backdrop';
    backdrop.className = 'lightbox-backdrop';
    backdrop.innerHTML = `
      <div class="lightbox-dialog" role="dialog" aria-modal="true" aria-labelledby="lb-title">
        <div class="lightbox-media">
          <img id="lb-img" src="" alt="">
        </div>
        <div class="lightbox-panel">
          <div class="lightbox-header">
            <div class="memory-author" id="lb-author"></div>
            <button type="button" class="modal-close" data-lb-close aria-label="Close">✕</button>
          </div>

          <div class="lightbox-scroll">
            <h2 class="lightbox-title" id="lb-title"></h2>
            <p class="lightbox-desc" id="lb-desc"></p>
            <div class="lightbox-tags" id="lb-tags"></div>

            <div class="lightbox-actions-bar">
              <button type="button" class="btn btn-secondary btn-sm" id="lb-like-btn">
                <span id="lb-like-icon">♡</span>
                <span id="lb-like-count">0</span>
              </button>
              <span id="lb-owner-actions" style="display:flex;gap:0.45rem;margin-left:auto;"></span>
            </div>

            <div class="comments-heading" id="lb-comments-heading">Comments</div>
            <div class="comments-list" id="lb-comments-list"></div>
          </div>

          <form class="lightbox-comment-form" id="lb-comment-form">
            <input type="text" id="lb-comment-input" maxlength="500" placeholder="Write a comment..." required>
            <button type="submit" class="btn btn-dark btn-sm">Post</button>
          </form>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
    backdrop.querySelector('[data-lb-close]').addEventListener('click', close);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop.classList.contains('open')) close();
    });

    backdrop.querySelector('#lb-like-btn').addEventListener('click', handleLike);
    backdrop.querySelector('#lb-comment-form').addEventListener('submit', handleAddComment);

    return backdrop;
  }

  function renderMemoryDetails(m) {
    activeMemory = m;

    const img = backdrop.querySelector('#lb-img');
    img.src = m.imageUrl;
    img.alt = m.title;

    backdrop.querySelector('#lb-author').innerHTML = `
      ${renderAvatarHtml(m.author)}
      <div>
        <div class="memory-author-name">${escHtml(m.author?.name || 'Member')}</div>
        <div style="font-size:0.75rem;color:var(--ink-muted);">@${escHtml(m.author?.username || '')} · ${escHtml(timeAgo(m.createdAt))}</div>
      </div>
    `;

    backdrop.querySelector('#lb-title').textContent = m.title;
    const descEl = backdrop.querySelector('#lb-desc');
    descEl.textContent = m.description || '';
    descEl.style.display = m.description ? '' : 'none';

    const tags = [];
    if (m.category) tags.push(`<span class="pill pill-accent">${escHtml(m.mood || '📸')} ${escHtml(m.category)}</span>`);
    tags.push(
      m.isPublic
        ? '<span class="pill pill-public">🌍 Public</span>'
        : '<span class="pill pill-private">🔒 Private</span>'
    );
    if (m.location) tags.push(`<span class="pill">⌖ ${escHtml(m.location)}</span>`);
    if (m.memoryDate) tags.push(`<span class="pill">${escHtml(formatDate(m.memoryDate))}</span>`);
    if (m.album?.title) tags.push(`<span class="pill">▤ ${escHtml(m.album.title)}</span>`);
    backdrop.querySelector('#lb-tags').innerHTML = tags.join('');

    updateLikeUI(m.isLiked, m.likesCount);

    const ownerWrap = backdrop.querySelector('#lb-owner-actions');
    if (m.isOwner) {
      ownerWrap.innerHTML = `
        <button type="button" class="btn btn-secondary btn-sm" id="lb-edit-btn">Edit</button>
        <button type="button" class="btn btn-danger btn-sm" id="lb-del-btn">Delete</button>
      `;
      ownerWrap.querySelector('#lb-edit-btn').addEventListener('click', () => {
        // Capture memory & callback BEFORE close() clears activeMemory
        const memoryToEdit = activeMemory;
        const callback = onChangeCallback;
        close();
        window.MW_MEMORY_MODAL.openEdit(memoryToEdit, {
          onSaved: () => {
            if (typeof callback === 'function') callback();
          },
        });
      });
      ownerWrap.querySelector('#lb-del-btn').addEventListener('click', handleDeleteMemory);
    } else {
      ownerWrap.innerHTML = '';
    }

    const commentForm = backdrop.querySelector('#lb-comment-form');
    const commentInput = backdrop.querySelector('#lb-comment-input');
    if (!window.MW_AUTH.isLoggedIn()) {
      commentInput.placeholder = 'Sign in to leave a comment...';
      commentInput.disabled = true;
      commentForm.querySelector('button').textContent = 'Sign in';
      commentForm.querySelector('button').type = 'button';
      commentForm.querySelector('button').onclick = () => (window.location.href = 'login.html');
    } else {
      commentInput.placeholder = 'Write a comment...';
      commentInput.disabled = false;
      commentForm.querySelector('button').textContent = 'Post';
      commentForm.querySelector('button').type = 'submit';
      commentForm.querySelector('button').onclick = null;
    }
  }

  function updateLikeUI(isLiked, count) {
    const btn = backdrop.querySelector('#lb-like-btn');
    btn.classList.toggle('btn-danger', Boolean(isLiked));
    btn.classList.toggle('btn-secondary', !isLiked);
    backdrop.querySelector('#lb-like-icon').textContent = isLiked ? '♥' : '♡';
    backdrop.querySelector('#lb-like-count').textContent = String(count || 0);
  }

  async function loadComments(memoryId) {
    const list = backdrop.querySelector('#lb-comments-list');
    const heading = backdrop.querySelector('#lb-comments-heading');
    list.innerHTML = '<div class="text-muted" style="font-size:0.86rem;">Loading comments...</div>';

    try {
      const res = await window.MW_API.get(`/memories/${memoryId}/comments`);
      const comments = res.comments || [];
      heading.textContent = `Comments (${comments.length})`;

      if (!comments.length) {
        list.innerHTML = '<div class="text-muted" style="font-size:0.86rem;">No comments yet. Start the conversation!</div>';
        return;
      }

      list.innerHTML = comments
        .map(
          (c) => `
        <div class="comment-item" data-comment-id="${escHtml(c.id)}">
          ${renderAvatarHtml(c.author)}
          <div class="comment-bubble">
            <div class="comment-top">
              <div>
                <span class="comment-author">${escHtml(c.author?.name || 'Member')}</span>
                <span class="comment-time"> · ${escHtml(timeAgo(c.createdAt))}</span>
              </div>
              ${c.canDelete ? `<button type="button" class="comment-del" data-del-comment="${escHtml(c.id)}" title="Delete comment">✕</button>` : ''}
            </div>
            <div class="comment-text">${escHtml(c.text)}</div>
          </div>
        </div>`
        )
        .join('');

      list.querySelectorAll('[data-del-comment]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const cid = btn.dataset.delComment;
          try {
            await window.MW_API.del(`/comments/${cid}`);
            toast('Comment removed.', 'success');
            loadComments(memoryId);
            if (typeof onChangeCallback === 'function') onChangeCallback();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      list.innerHTML = `<div class="text-muted" style="font-size:0.86rem;">${escHtml(err.message)}</div>`;
    }
  }

  async function handleLike() {
    if (!activeMemory) return;
    if (!window.MW_AUTH.isLoggedIn()) {
      toast('Sign in to like memories.', 'info');
      window.setTimeout(() => (window.location.href = 'login.html'), 600);
      return;
    }

    try {
      const res = await window.MW_API.post(`/memories/${activeMemory.id}/like`);
      activeMemory.isLiked = res.isLiked;
      activeMemory.likesCount = res.likesCount;
      updateLikeUI(res.isLiked, res.likesCount);
      document.dispatchEvent(
        new CustomEvent('mw:like-changed', {
          detail: { id: activeMemory.id, isLiked: res.isLiked, likesCount: res.likesCount },
        })
      );
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function handleAddComment(e) {
    e.preventDefault();
    if (!activeMemory || !window.MW_AUTH.isLoggedIn()) return;

    const input = backdrop.querySelector('#lb-comment-input');
    const text = input.value.trim();
    if (!text) return;

    try {
      await window.MW_API.post(`/memories/${activeMemory.id}/comments`, { text });
      input.value = '';
      toast('Comment posted.', 'success');
      await loadComments(activeMemory.id);
      if (typeof onChangeCallback === 'function') onChangeCallback();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function handleDeleteMemory() {
    if (!activeMemory) return;
    const delBtn = backdrop.querySelector('#lb-del-btn');
    const editBtn = backdrop.querySelector('#lb-edit-btn');
    const callback = onChangeCallback;

    await window.MW_UI.confirmAndDeleteMemory(activeMemory, {
      triggerBtn: delBtn,
      siblingBtn: editBtn,
      onDeleted: () => {
        close();
        if (typeof callback === 'function') {
          callback();
        } else {
          document.dispatchEvent(new CustomEvent('mw:memory-changed'));
        }
      },
    });
  }

  async function open(memoryOrId, { onChange } = {}) {
    ensureLightbox();
    onChangeCallback = onChange || null;
    backdrop.classList.add('open');

    if (typeof memoryOrId === 'object' && memoryOrId !== null) {
      renderMemoryDetails(memoryOrId);
      loadComments(memoryOrId.id);
    }

    const id = typeof memoryOrId === 'string' ? memoryOrId : memoryOrId?.id;
    if (!id) return;

    try {
      const res = await window.MW_API.get(`/memories/${id}`);
      if (res?.memory) {
        renderMemoryDetails(res.memory);
        if (typeof memoryOrId === 'string') {
          loadComments(res.memory.id);
        }
      }
    } catch (err) {
      toast(err.message, 'error');
      close();
    }
  }

  function close() {
    if (backdrop) backdrop.classList.remove('open');
    activeMemory = null;
  }

  window.MW_LIGHTBOX = { open, close };
})();
