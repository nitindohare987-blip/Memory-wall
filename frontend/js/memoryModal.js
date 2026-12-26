/**
 * Memory Wall 2.0 — Create / Edit Memory Modal
 * Supports drag-and-drop upload, live preview, category, mood, album & visibility.
 */
(function () {
  const { CATEGORIES, MOODS } = window.MW_CONFIG;
  const { escHtml, toast, setButtonLoading } = window.MW_UI;

  let backdrop = null;
  let editingId = null;
  let originalImageUrl = '';
  let isSubmitting = false;
  let selectedMood = '📸';
  let isPublic = true;
  let onSavedCallback = null;
  let userAlbums = [];
  let selectedFile = null;

  function ensureModal() {
    if (backdrop) return backdrop;

    backdrop = document.createElement('div');
    backdrop.id = 'memory-modal-backdrop';
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="mm-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="mm-title">Save a Memory</h2>
            <p class="modal-subtitle" id="mm-subtitle">Upload a photo to Cloudinary and capture the moment.</p>
          </div>
          <button type="button" class="modal-close" data-mm-close aria-label="Close">✕</button>
        </div>

        <form id="mm-form" novalidate>
          <div class="form-error" id="mm-error"></div>

          <div class="form-group">
            <label class="form-label">
              <span>Photo <span id="mm-photo-req">*</span></span>
              <span class="form-hint">JPEG, PNG, WebP, GIF · max 5MB</span>
            </label>
            <div class="dropzone" id="mm-dropzone">
              <input type="file" id="mm-file" accept="image/jpeg,image/png,image/webp,image/gif">
              <div id="mm-drop-prompt">
                <div class="dropzone-icon">🖼️</div>
                <div class="dropzone-title">Click to choose or drag a photo here</div>
                <div class="dropzone-sub">Stored securely in Cloudinary with auto-optimization</div>
              </div>
              <div class="dropzone-preview-wrap" id="mm-preview-wrap">
                <img id="mm-preview" class="dropzone-preview" alt="Selected memory preview">
                <span class="dropzone-replace-hint" id="mm-replace-hint">Click or drag to replace photo</span>
              </div>
            </div>
            <div class="dropzone-meta-bar" id="mm-meta-bar">
              <span id="mm-file-status">New photo selected</span>
              <button type="button" class="dropzone-revert-btn" id="mm-revert-btn">Keep current photo</button>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="mm-input-title">Memory Title *</label>
            <input type="text" id="mm-input-title" class="form-control" maxlength="90" placeholder="e.g. Golden hour by the ghats" required>
          </div>

          <div class="form-group">
            <label class="form-label" for="mm-input-desc">Story / Reflection</label>
            <textarea id="mm-input-desc" class="form-control" maxlength="1200" placeholder="What happened? What made this moment worth keeping?"></textarea>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="mm-input-location">Location</label>
              <input type="text" id="mm-input-location" class="form-control" maxlength="60" placeholder="e.g. Varanasi, India">
            </div>
            <div class="form-group">
              <label class="form-label" for="mm-input-date">Date Captured</label>
              <input type="date" id="mm-input-date" class="form-control">
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="mm-input-category">Category</label>
              <select id="mm-input-category" class="form-control">
                ${CATEGORIES.map((c) => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="mm-input-album">Album (optional)</label>
              <select id="mm-input-album" class="form-control">
                <option value="">No album</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Mood</label>
            <div class="mood-picker" id="mm-mood-picker">
              ${MOODS.map(
                (m) => `<button type="button" class="mood-btn" data-mood="${escHtml(m)}">${escHtml(m)}</button>`
              ).join('')}
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Visibility</label>
            <div class="visibility-toggle" role="group" aria-label="Memory visibility">
              <button type="button" class="vis-option active" data-vis="true">🌍 Public Gallery</button>
              <button type="button" class="vis-option" data-vis="false">🔒 Private Only</button>
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-mm-close>Cancel</button>
            <button type="submit" class="btn btn-primary" id="mm-submit">Save Memory</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(backdrop);

    // Events
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
    backdrop.querySelectorAll('[data-mm-close]').forEach((btn) => btn.addEventListener('click', close));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop.classList.contains('open')) close();
    });

    const dropzone = backdrop.querySelector('#mm-dropzone');
    const fileInput = backdrop.querySelector('#mm-file');
    const preview = backdrop.querySelector('#mm-preview');
    const previewWrap = backdrop.querySelector('#mm-preview-wrap');
    const promptEl = backdrop.querySelector('#mm-drop-prompt');
    const metaBar = backdrop.querySelector('#mm-meta-bar');
    const fileStatus = backdrop.querySelector('#mm-file-status');
    const revertBtn = backdrop.querySelector('#mm-revert-btn');

    const handleFile = (file) => {
      if (!file || isSubmitting) return;
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
        showError('Please select a JPEG, PNG, WebP, or GIF image.');
        fileInput.value = '';
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        showError('Image must be 5MB or smaller.');
        fileInput.value = '';
        return;
      }
      clearError();
      selectedFile = file;
      const reader = new FileReader();
      reader.onload = () => {
        preview.src = reader.result;
        previewWrap.classList.add('show');
        promptEl.style.display = 'none';
        const kb = Math.max(1, Math.round(file.size / 1024));
        fileStatus.textContent = editingId
          ? `Replacement ready: ${file.name} (${kb} KB)`
          : `Selected: ${file.name} (${kb} KB)`;
        revertBtn.textContent = editingId ? 'Keep current photo' : 'Remove photo';
        metaBar.classList.add('show');
      };
      reader.readAsDataURL(file);
    };

    revertBtn.addEventListener('click', () => {
      if (isSubmitting) return;
      selectedFile = null;
      fileInput.value = '';
      clearError();
      metaBar.classList.remove('show');
      if (editingId && originalImageUrl) {
        preview.src = originalImageUrl;
        previewWrap.classList.add('show');
        promptEl.style.display = 'none';
      } else {
        preview.src = '';
        previewWrap.classList.remove('show');
        promptEl.style.display = '';
      }
    });

    fileInput.addEventListener('change', (e) => handleFile(e.target.files[0]));
    ['dragenter', 'dragover'].forEach((evt) =>
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      })
    );
    ['dragleave', 'drop'].forEach((evt) =>
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
      })
    );
    dropzone.addEventListener('drop', (e) => {
      if (e.dataTransfer?.files?.length) {
        handleFile(e.dataTransfer.files[0]);
      }
    });

    backdrop.querySelectorAll('.mood-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedMood = btn.dataset.mood;
        syncMoodButtons();
      });
    });

    backdrop.querySelectorAll('.vis-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        isPublic = btn.dataset.vis === 'true';
        syncVisibilityButtons();
      });
    });

    backdrop.querySelector('#mm-form').addEventListener('submit', handleSubmit);
    return backdrop;
  }

  function showError(msg) {
    const el = backdrop.querySelector('#mm-error');
    el.textContent = msg;
    el.classList.add('show');
  }

  function clearError() {
    const el = backdrop.querySelector('#mm-error');
    el.textContent = '';
    el.classList.remove('show');
  }

  function syncMoodButtons() {
    backdrop.querySelectorAll('.mood-btn').forEach((b) => {
      b.classList.toggle('selected', b.dataset.mood === selectedMood);
    });
  }

  function syncVisibilityButtons() {
    backdrop.querySelectorAll('.vis-option').forEach((b) => {
      b.classList.toggle('active', (b.dataset.vis === 'true') === isPublic);
    });
  }

  async function loadAlbumsSelect(selectedAlbumId = '') {
    const select = backdrop.querySelector('#mm-input-album');
    try {
      const res = await window.MW_API.get('/albums');
      userAlbums = res.albums || [];
    } catch (_) {
      userAlbums = [];
    }
    select.innerHTML =
      '<option value="">No album</option>' +
      userAlbums
        .map(
          (a) =>
            `<option value="${escHtml(a.id)}" ${String(a.id) === String(selectedAlbumId) ? 'selected' : ''}>${escHtml(a.title)}</option>`
        )
        .join('');
  }

  function resetForm() {
    selectedFile = null;
    originalImageUrl = '';
    clearError();
    backdrop.querySelector('#mm-form').reset();
    backdrop.querySelector('#mm-file').value = '';
    backdrop.querySelector('#mm-preview').src = '';
    backdrop.querySelector('#mm-preview-wrap').classList.remove('show');
    backdrop.querySelector('#mm-meta-bar').classList.remove('show');
    backdrop.querySelector('#mm-drop-prompt').style.display = '';
    selectedMood = '📸';
    isPublic = true;
    syncMoodButtons();
    syncVisibilityButtons();
  }

  async function openCreate({ defaultAlbumId = '', onSaved } = {}) {
    if (!window.MW_AUTH.isLoggedIn()) {
      window.location.href = 'login.html';
      return;
    }
    ensureModal();
    editingId = null;
    onSavedCallback = onSaved || null;
    resetForm();

    backdrop.querySelector('#mm-title').textContent = 'Save a Memory';
    backdrop.querySelector('#mm-subtitle').textContent = 'Upload a photo to Cloudinary and capture the moment.';
    backdrop.querySelector('#mm-photo-req').textContent = '*';
    backdrop.querySelector('#mm-replace-hint').textContent = 'Click or drag to change photo';
    backdrop.querySelector('#mm-submit').textContent = 'Save Memory';
    backdrop.querySelector('#mm-input-date').value = new Date().toISOString().split('T')[0];

    await loadAlbumsSelect(defaultAlbumId);
    backdrop.classList.add('open');
    backdrop.querySelector('#mm-input-title').focus();
  }

  async function openEdit(memory, { onSaved } = {}) {
    if (!memory || !memory.id) return;
    ensureModal();
    editingId = memory.id;
    onSavedCallback = onSaved || null;
    resetForm();

    backdrop.querySelector('#mm-title').textContent = 'Edit Memory';
    backdrop.querySelector('#mm-subtitle').textContent = 'Update details or replace the photo. The old image is removed safely.';
    backdrop.querySelector('#mm-photo-req').textContent = '(optional)';
    backdrop.querySelector('#mm-replace-hint').textContent = 'Click or drag to replace photo';
    backdrop.querySelector('#mm-submit').textContent = 'Save Changes';

    backdrop.querySelector('#mm-input-title').value = memory.title || '';
    backdrop.querySelector('#mm-input-desc').value = memory.description || '';
    backdrop.querySelector('#mm-input-location').value = memory.location || '';
    backdrop.querySelector('#mm-input-category').value = memory.category || 'Everyday';
    if (memory.memoryDate) {
      backdrop.querySelector('#mm-input-date').value = new Date(memory.memoryDate).toISOString().split('T')[0];
    }

    if (memory.imageUrl) {
      originalImageUrl = memory.imageUrl;
      const preview = backdrop.querySelector('#mm-preview');
      preview.src = memory.imageUrl;
      backdrop.querySelector('#mm-preview-wrap').classList.add('show');
      backdrop.querySelector('#mm-drop-prompt').style.display = 'none';
    }

    selectedMood = memory.mood || '📸';
    isPublic = Boolean(memory.isPublic);
    syncMoodButtons();
    syncVisibilityButtons();

    await loadAlbumsSelect(memory.album?.id || '');
    backdrop.classList.add('open');
    backdrop.querySelector('#mm-input-title').focus();
  }

  function close() {
    if (isSubmitting) return;
    if (backdrop) backdrop.classList.remove('open');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    clearError();

    const title = backdrop.querySelector('#mm-input-title').value.trim();
    if (title.length < 2) {
      showError('Please enter a title (at least 2 characters).');
      return;
    }

    if (!editingId && !selectedFile) {
      showError('Please upload a photo for your memory.');
      return;
    }

    const formData = new FormData();
    formData.append('title', title);
    formData.append('description', backdrop.querySelector('#mm-input-desc').value.trim());
    formData.append('location', backdrop.querySelector('#mm-input-location').value.trim());
    formData.append('category', backdrop.querySelector('#mm-input-category').value);
    formData.append('mood', selectedMood);
    formData.append('isPublic', String(isPublic));
    formData.append('album', backdrop.querySelector('#mm-input-album').value);

    const dateVal = backdrop.querySelector('#mm-input-date').value;
    if (dateVal) formData.append('memoryDate', dateVal);
    if (selectedFile) formData.append('image', selectedFile);

    const submitBtn = backdrop.querySelector('#mm-submit');
    const closeBtns = backdrop.querySelectorAll('[data-mm-close]');
    isSubmitting = true;
    closeBtns.forEach((b) => (b.disabled = true));
    setButtonLoading(
      submitBtn,
      true,
      editingId ? (selectedFile ? 'Replacing photo...' : 'Updating...') : 'Uploading...'
    );

    const wasEdit = Boolean(editingId);
    try {
      const res = wasEdit
        ? await window.MW_API.put(`/memories/${editingId}`, formData)
        : await window.MW_API.post('/memories', formData);

      isSubmitting = false;
      closeBtns.forEach((b) => (b.disabled = false));
      toast(res?.message || (wasEdit ? 'Memory updated!' : 'Memory added to your wall!'), 'success');
      close();
      if (typeof onSavedCallback === 'function') {
        onSavedCallback(res.memory, wasEdit);
      } else {
        document.dispatchEvent(new CustomEvent('mw:memory-changed', { detail: { memory: res.memory, isEdit: wasEdit } }));
      }
    } catch (err) {
      showError(err.message || 'Something went wrong while saving your memory.');
    } finally {
      isSubmitting = false;
      closeBtns.forEach((b) => (b.disabled = false));
      setButtonLoading(submitBtn, false);
    }
  }

  window.MW_MEMORY_MODAL = { openCreate, openEdit, close };
})();
