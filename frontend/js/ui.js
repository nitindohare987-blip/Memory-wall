/**
 * Memory Wall 2.0 — Shared UI Helpers
 * Escaping, toasts, modals, confirm dialog, dates, avatars, skeletons
 */
(function () {
  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function timeAgo(dateStr) {
    if (!dateStr) return '';
    const diffSec = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diffSec < 60) return 'just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
    return formatDate(dateStr);
  }

  function initials(name) {
    if (!name) return '?';
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('');
  }

  function renderAvatarHtml(user, extraClass = '') {
    const cls = `avatar-circle ${extraClass}`.trim();
    if (user && user.avatar) {
      return `<span class="${cls}"><img src="${escHtml(user.avatar)}" alt="${escHtml(user.name || 'User')}"></span>`;
    }
    return `<span class="${cls}">${escHtml(initials(user?.name || user?.username))}</span>`;
  }

  function ensureToastContainer() {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }
    return container;
  }

  function toast(message, type = 'info', duration = 3400) {
    const container = ensureToastContainer();
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    const icon = type === 'success' ? '✓' : type === 'error' ? '!' : '✦';
    el.innerHTML = `<span aria-hidden="true">${icon}</span><span>${escHtml(message)}</span>`;
    container.appendChild(el);
    window.setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'opacity 0.2s, transform 0.2s';
      window.setTimeout(() => el.remove(), 220);
    }, duration);
  }

  function setButtonLoading(btn, isLoading, loadingText = 'Saving...') {
    if (!btn) return;
    if (isLoading) {
      if (!btn.dataset.originalHtml) btn.dataset.originalHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${escHtml(loadingText)}</span>`;
    } else {
      btn.disabled = false;
      if (btn.dataset.originalHtml) {
        btn.innerHTML = btn.dataset.originalHtml;
        delete btn.dataset.originalHtml;
      }
    }
  }

  function showConfirm({ title = 'Are you sure?', message = 'This action cannot be undone.', confirmText = 'Delete', danger = true }) {
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop open';
      backdrop.innerHTML = `
        <div class="modal-dialog" style="max-width:410px;" role="alertdialog" aria-modal="true">
          <div class="modal-header" style="margin-bottom:0.7rem;">
            <div>
              <h2 class="modal-title" style="font-size:1.28rem;">${escHtml(title)}</h2>
            </div>
          </div>
          <p class="text-muted" style="font-size:0.93rem;line-height:1.55;">${escHtml(message)}</p>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-action="cancel">Cancel</button>
            <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm">${escHtml(confirmText)}</button>
          </div>
        </div>
      `;

      const close = (result) => {
        backdrop.remove();
        document.removeEventListener('keydown', onKey);
        resolve(result);
      };

      const onKey = (e) => {
        if (e.key === 'Escape') close(false);
      };

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) close(false);
      });
      backdrop.querySelector('[data-action="cancel"]').addEventListener('click', () => close(false));
      backdrop.querySelector('[data-action="confirm"]').addEventListener('click', () => close(true));
      document.addEventListener('keydown', onKey);
      document.body.appendChild(backdrop);
    });
  }

  function renderMasonrySkeletons(container, count = 8) {
    const heights = [220, 300, 190, 260, 240, 280, 200, 250];
    container.innerHTML = Array.from({ length: count })
      .map(
        (_, i) => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skeleton skeleton-img" style="height:${heights[i % heights.length]}px;"></div>
        <div class="skeleton skeleton-line"></div>
        <div class="skeleton skeleton-line short"></div>
      </div>`
      )
      .join('');
  }

  function renderMemoryCardHtml(m, options = {}) {
    const { showVisibility = false, showRemoveFromAlbum = false } = options;
    const heartIcon = m.isLiked ? '♥' : '♡';
    const visBadge = showVisibility
      ? `<span class="memory-badge ${m.isPublic ? '' : 'private'}">${m.isPublic ? 'Public' : 'Private'}</span>`
      : `<span class="memory-badge">${escHtml(m.category || 'Everyday')}</span>`;

    const metaParts = [];
    if (m.location) metaParts.push(`<span>⌖ ${escHtml(m.location)}</span>`);
    if (m.memoryDate) metaParts.push(`<span>${escHtml(formatDate(m.memoryDate))}</span>`);

    const aspectHint = m.imageWidth && m.imageHeight
      ? `style="aspect-ratio:${m.imageWidth}/${m.imageHeight};"`
      : '';

    const ownerActionsHtml = m.isOwner
      ? `
        <div class="card-owner-actions" role="group" aria-label="Manage memory">
          ${
            showRemoveFromAlbum
              ? `<button type="button" class="owner-action-btn album-remove-btn" data-remove-mem="${escHtml(m.id)}" title="Remove from album">Remove</button>`
              : ''
          }
          <button type="button" class="owner-action-btn" data-edit-id="${escHtml(m.id)}" title="Edit memory" aria-label="Edit memory">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9"></path>
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"></path>
            </svg>
            <span>Edit</span>
          </button>
          <button type="button" class="owner-action-btn delete" data-delete-id="${escHtml(m.id)}" title="Delete memory" aria-label="Delete memory">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
              <path d="M10 11v6"></path>
              <path d="M14 11v6"></path>
            </svg>
            <span>Delete</span>
          </button>
        </div>`
      : '';

    const photoCount = Number(m.imageCount || (Array.isArray(m.images) ? m.images.length : 1));
    const countBadgeHtml =
      photoCount > 1
        ? `<span class="memory-count-badge" aria-label="${photoCount} photos" title="${photoCount} photos">
            <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <rect x="2" y="2" width="9" height="9" rx="1.6"></rect>
              <path d="M5.5 14H12.5A1.5 1.5 0 0 0 14 12.5V5.5"></path>
            </svg>
            <span>${photoCount}</span>
          </span>`
        : '';

    return `
      <article class="memory-card" data-memory-id="${escHtml(m.id)}">
        <div class="memory-media" ${aspectHint}>
          <img src="${escHtml(m.imageUrl)}" alt="${escHtml(m.title)}" loading="lazy">
          <div class="memory-overlay-top">
            ${visBadge}
            <span class="memory-mood" title="Mood">${escHtml(m.mood || '📸')}</span>
          </div>
          ${countBadgeHtml}
        </div>
        <div class="memory-content">
          <h3 class="memory-title">${escHtml(m.title)}</h3>
          ${m.description ? `<p class="memory-desc">${escHtml(m.description)}</p>` : ''}
          ${metaParts.length ? `<div class="memory-meta-row">${metaParts.join('')}</div>` : ''}
        </div>
        <div class="memory-footer">
          <div class="memory-author">
            ${renderAvatarHtml(m.author)}
            <span class="memory-author-name">${escHtml(m.author?.name || 'Member')}</span>
          </div>
          <div class="memory-stats">
            <button type="button" class="card-action-btn like-btn ${m.isLiked ? 'liked' : ''}" data-like-id="${escHtml(m.id)}" aria-label="Like memory">
              <span>${heartIcon}</span>
              <span class="like-count">${Number(m.likesCount || 0)}</span>
            </button>
            <span class="card-action-btn" aria-label="Comments">
              <span>💬</span>
              <span>${Number(m.commentsCount || 0)}</span>
            </span>
          </div>
        </div>
        ${ownerActionsHtml}
      </article>
    `;
  }

  async function confirmAndDeleteMemory(memory, { triggerBtn = null, siblingBtn = null, onDeleted = null } = {}) {
    if (!memory?.id) return false;
    const count = Number(memory.imageCount || (Array.isArray(memory.images) ? memory.images.length : 1));
    const photoText = count > 1 ? `all ${count} Cloudinary photos` : 'its Cloudinary photo';
    const confirmed = await showConfirm({
      title: 'Delete this memory?',
      message: `"${memory.title || 'This memory'}" and ${photoText} will be permanently deleted, along with all comments.`,
      confirmText: 'Delete permanently',
    });
    if (!confirmed) return false;

    if (triggerBtn) setButtonLoading(triggerBtn, true, 'Deleting...');
    if (siblingBtn) siblingBtn.disabled = true;

    try {
      const res = await window.MW_API.del(`/memories/${memory.id}`);
      toast(res?.message || 'Memory deleted successfully.', 'success');
      if (typeof onDeleted === 'function') {
        onDeleted(memory.id);
      } else {
        document.dispatchEvent(new CustomEvent('mw:memory-changed', { detail: { deletedId: memory.id } }));
      }
      return true;
    } catch (err) {
      toast(err.message || 'Could not delete memory.', 'error');
      return false;
    } finally {
      if (triggerBtn && triggerBtn.isConnected) setButtonLoading(triggerBtn, false);
      if (siblingBtn && siblingBtn.isConnected) siblingBtn.disabled = false;
    }
  }

  function bindOwnerCardActions(container, getMemories, { onChanged = null } = {}) {
    container.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.editId;
        const memory = getMemories().find((m) => String(m.id) === String(id));
        if (!memory || !memory.isOwner) return;
        window.MW_MEMORY_MODAL.openEdit(memory, {
          onSaved: (updated) => {
            if (typeof onChanged === 'function') onChanged(updated, 'edit');
          },
        });
      });
    });

    container.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.dataset.deleteId;
        const memory = getMemories().find((m) => String(m.id) === String(id));
        if (!memory || !memory.isOwner) return;
        const editBtn = btn.parentElement?.querySelector('[data-edit-id]');
        await confirmAndDeleteMemory(memory, {
          triggerBtn: btn,
          siblingBtn: editBtn,
          onDeleted: () => {
            if (typeof onChanged === 'function') onChanged(memory, 'delete');
          },
        });
      });
    });
  }

  window.MW_UI = {
    escHtml,
    formatDate,
    timeAgo,
    initials,
    renderAvatarHtml,
    toast,
    setButtonLoading,
    showConfirm,
    renderMasonrySkeletons,
    renderMemoryCardHtml,
    confirmAndDeleteMemory,
    bindOwnerCardActions,
  };
})();
