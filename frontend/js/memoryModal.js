/**
 * Memory Wall 2.0 — Create / Edit Memory Modal (Multi-Photo Support)
 * Upload up to 10 photos, preview & remove before upload, add/remove existing photos,
 * and choose a cover photo.
 */
(function () {
  const { CATEGORIES, MOODS, MAX_PHOTOS = 10, MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024, ALLOWED_IMAGE_TYPES } =
    window.MW_CONFIG;
  const ALLOWED_TYPES = ALLOWED_IMAGE_TYPES || ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const { escHtml, toast, setButtonLoading } = window.MW_UI;

  let backdrop = null;
  let editingId = null;
  let isSubmitting = false;
  let selectedMood = '📸';
  let isPublic = true;
  let onSavedCallback = null;
  let userAlbums = [];

  // Multi-photo state
  let existingPhotos = [];     // [{ url, publicId, width, height }]
  let removedPublicIds = new Set();
  let stagedFiles = [];        // [{ uid, file, previewUrl }]
  let coverSelection = null;   // { type: 'existing', publicId } | { type: 'new', uid }
  let uidCounter = 0;

  function remainingExisting() {
    return existingPhotos.filter((p) => !removedPublicIds.has(p.publicId));
  }

  function totalPhotoCount() {
    return remainingExisting().length + stagedFiles.length;
  }

  function ensureValidCover() {
    const kept = remainingExisting();
    if (coverSelection) {
      if (coverSelection.type === 'existing' && kept.some((p) => p.publicId === coverSelection.publicId)) {
        return;
      }
      if (coverSelection.type === 'new' && stagedFiles.some((f) => f.uid === coverSelection.uid)) {
        return;
      }
    }
    if (kept.length > 0) {
      coverSelection = { type: 'existing', publicId: kept[0].publicId };
    } else if (stagedFiles.length > 0) {
      coverSelection = { type: 'new', uid: stagedFiles[0].uid };
    } else {
      coverSelection = null;
    }
  }

  function revokeStagedUrls() {
    stagedFiles.forEach((item) => {
      try {
        URL.revokeObjectURL(item.previewUrl);
      } catch (_) {
        // Ignore
      }
    });
    stagedFiles = [];
  }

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
            <p class="modal-subtitle" id="mm-subtitle">Upload up to ${MAX_PHOTOS} photos and capture the moment.</p>
          </div>
          <button type="button" class="modal-close" data-mm-close aria-label="Close">✕</button>
        </div>

        <form id="mm-form" novalidate>
          <div class="form-error" id="mm-error"></div>

          <div class="form-group">
            <label class="form-label">
              <span>Photos <span id="mm-photo-req">*</span></span>
              <span class="form-hint" id="mm-photo-count">0 / ${MAX_PHOTOS} · max 5MB each</span>
            </label>
            <div class="dropzone" id="mm-dropzone">
              <input type="file" id="mm-file" accept="image/jpeg,image/png,image/webp,image/gif" multiple>
              <div class="dropzone-icon">🖼️</div>
              <div class="dropzone-title" id="mm-drop-title">Click to select or drag photos here</div>
              <div class="dropzone-sub">JPEG, PNG, WebP, GIF · up to ${MAX_PHOTOS} photos per memory</div>
            </div>

            <div class="photo-grid" id="mm-photo-grid" aria-label="Selected photos"></div>

            <div class="photo-toolbar" id="mm-photo-toolbar">
              <span id="mm-toolbar-hint">Click any photo to set it as the cover.</span>
              <button type="button" class="dropzone-revert-btn hidden" id="mm-undo-removals-btn">Undo removals</button>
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

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
    backdrop.querySelectorAll('[data-mm-close]').forEach((btn) => btn.addEventListener('click', close));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop.classList.contains('open')) close();
    });

    const dropzone = backdrop.querySelector('#mm-dropzone');
    const fileInput = backdrop.querySelector('#mm-file');

    fileInput.addEventListener('change', (e) => {
      handleFiles(Array.from(e.target.files || []));
      fileInput.value = '';
    });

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
        handleFiles(Array.from(e.dataTransfer.files));
      }
    });

    backdrop.querySelector('#mm-undo-removals-btn').addEventListener('click', () => {
      if (isSubmitting) return;
      if (existingPhotos.length + stagedFiles.length > MAX_PHOTOS) {
        showError(`Cannot restore all photos — maximum is ${MAX_PHOTOS}. Remove a newly added photo first.`);
        return;
      }
      removedPublicIds.clear();
      clearError();
      ensureValidCover();
      renderPhotoGrid();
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

  function handleFiles(files) {
    if (!files.length || isSubmitting) return;
    clearError();

    const errors = [];
    let availableSlots = MAX_PHOTOS - totalPhotoCount();

    if (availableSlots <= 0) {
      showError(`Maximum of ${MAX_PHOTOS} photos reached. Remove a photo to add another.`);
      return;
    }

    for (const file of files) {
      if (availableSlots <= 0) {
        errors.push(`Only ${MAX_PHOTOS} photos are allowed per memory; extra files were skipped.`);
        break;
      }
      if (!ALLOWED_TYPES.includes(file.type)) {
        errors.push(`"${file.name}" skipped (only JPEG, PNG, WebP, or GIF allowed).`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        errors.push(`"${file.name}" skipped (exceeds 5MB limit).`);
        continue;
      }
      uidCounter += 1;
      stagedFiles.push({
        uid: `new-${uidCounter}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
      availableSlots -= 1;
    }

    if (errors.length) {
      showError(errors.join(' '));
    }

    ensureValidCover();
    renderPhotoGrid();
  }

  function renderPhotoGrid() {
    const grid = backdrop.querySelector('#mm-photo-grid');
    const dropzone = backdrop.querySelector('#mm-dropzone');
    const dropTitle = backdrop.querySelector('#mm-drop-title');
    const countEl = backdrop.querySelector('#mm-photo-count');
    const toolbar = backdrop.querySelector('#mm-photo-toolbar');
    const hintEl = backdrop.querySelector('#mm-toolbar-hint');
    const undoBtn = backdrop.querySelector('#mm-undo-removals-btn');

    const kept = remainingExisting();
    const total = kept.length + stagedFiles.length;
    const removedCount = removedPublicIds.size;

    countEl.textContent = `${total} / ${MAX_PHOTOS} · max 5MB each`;
    dropzone.classList.toggle('compact', total > 0);
    dropTitle.textContent =
      total >= MAX_PHOTOS
        ? `Limit reached (${MAX_PHOTOS} photos)`
        : total > 0
          ? `Add more photos (${MAX_PHOTOS - total} remaining)`
          : 'Click to select or drag photos here';

    if (total === 0 && removedCount === 0) {
      grid.innerHTML = '';
      toolbar.classList.remove('show');
      return;
    }

    const existingHtml = kept
      .map((img) => {
        const isCover = coverSelection?.type === 'existing' && coverSelection.publicId === img.publicId;
        return `
          <div class="photo-tile ${isCover ? 'is-cover' : ''}" data-cover-existing="${escHtml(img.publicId)}" title="Click to set as cover photo">
            <img src="${escHtml(img.url)}" alt="Memory photo">
            ${isCover ? '<span class="photo-tile-badge">Cover</span>' : ''}
            <button type="button" class="photo-tile-remove" data-remove-existing="${escHtml(img.publicId)}" aria-label="Remove photo" title="Remove photo">✕</button>
          </div>`;
      })
      .join('');

    const newHtml = stagedFiles
      .map((item) => {
        const isCover = coverSelection?.type === 'new' && coverSelection.uid === item.uid;
        return `
          <div class="photo-tile ${isCover ? 'is-cover' : ''}" data-cover-new="${escHtml(item.uid)}" title="Click to set as cover photo">
            <img src="${escHtml(item.previewUrl)}" alt="${escHtml(item.file.name)}">
            <span class="photo-tile-badge">${isCover ? 'Cover · New' : 'New'}</span>
            <button type="button" class="photo-tile-remove" data-remove-new="${escHtml(item.uid)}" aria-label="Remove selected photo" title="Remove selected photo">✕</button>
          </div>`;
      })
      .join('');

    grid.innerHTML = existingHtml + newHtml;
    toolbar.classList.add('show');

    hintEl.textContent =
      removedCount > 0
        ? `${removedCount} existing ${removedCount === 1 ? 'photo' : 'photos'} marked for removal on save.`
        : total > 1
          ? 'Click any photo to set it as the cover.'
          : 'This photo will appear as the memory cover.';
    undoBtn.classList.toggle('hidden', removedCount === 0);

    // Bind cover selection
    grid.querySelectorAll('[data-cover-existing]').forEach((tile) => {
      tile.addEventListener('click', (e) => {
        if (e.target.closest('.photo-tile-remove') || isSubmitting) return;
        coverSelection = { type: 'existing', publicId: tile.dataset.coverExisting };
        renderPhotoGrid();
      });
    });

    grid.querySelectorAll('[data-cover-new]').forEach((tile) => {
      tile.addEventListener('click', (e) => {
        if (e.target.closest('.photo-tile-remove') || isSubmitting) return;
        coverSelection = { type: 'new', uid: tile.dataset.coverNew };
        renderPhotoGrid();
      });
    });

    // Bind removals
    grid.querySelectorAll('[data-remove-existing]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isSubmitting) return;
        if (totalPhotoCount() <= 1) {
          showError('A memory must keep at least one photo. Add another photo first.');
          return;
        }
        clearError();
        removedPublicIds.add(btn.dataset.removeExisting);
        ensureValidCover();
        renderPhotoGrid();
      });
    });

    grid.querySelectorAll('[data-remove-new]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isSubmitting) return;
        const uid = btn.dataset.removeNew;
        const idx = stagedFiles.findIndex((f) => f.uid === uid);
        if (idx !== -1) {
          try {
            URL.revokeObjectURL(stagedFiles[idx].previewUrl);
          } catch (_) {
            // Ignore
          }
          stagedFiles.splice(idx, 1);
        }
        clearError();
        ensureValidCover();
        renderPhotoGrid();
      });
    });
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
    revokeStagedUrls();
    existingPhotos = [];
    removedPublicIds.clear();
    coverSelection = null;
    clearError();
    backdrop.querySelector('#mm-form').reset();
    backdrop.querySelector('#mm-file').value = '';
    selectedMood = '📸';
    isPublic = true;
    syncMoodButtons();
    syncVisibilityButtons();
    renderPhotoGrid();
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
    backdrop.querySelector('#mm-subtitle').textContent = `Upload up to ${MAX_PHOTOS} photos and capture the moment.`;
    backdrop.querySelector('#mm-photo-req').textContent = '*';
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
    backdrop.querySelector('#mm-subtitle').textContent = 'Add photos, remove individual images, or pick a new cover.';
    backdrop.querySelector('#mm-photo-req').textContent = '';
    backdrop.querySelector('#mm-submit').textContent = 'Save Changes';

    // Fetch fresh owner payload so publicIds for every image are guaranteed present
    let fullMemory = memory;
    try {
      const fresh = await window.MW_API.get(`/memories/${memory.id}`);
      if (fresh?.memory) fullMemory = fresh.memory;
    } catch (_) {
      // Fall back to passed memory object
    }

    backdrop.querySelector('#mm-input-title').value = fullMemory.title || '';
    backdrop.querySelector('#mm-input-desc').value = fullMemory.description || '';
    backdrop.querySelector('#mm-input-location').value = fullMemory.location || '';
    backdrop.querySelector('#mm-input-category').value = fullMemory.category || 'Everyday';
    if (fullMemory.memoryDate) {
      backdrop.querySelector('#mm-input-date').value = new Date(fullMemory.memoryDate).toISOString().split('T')[0];
    }

    existingPhotos = Array.isArray(fullMemory.images)
      ? fullMemory.images.filter((img) => img && img.url && img.publicId)
      : [];

    const initialCoverIdx =
      typeof fullMemory.coverIndex === 'number' && fullMemory.coverIndex >= 0 && fullMemory.coverIndex < existingPhotos.length
        ? fullMemory.coverIndex
        : 0;
    if (existingPhotos[initialCoverIdx]) {
      coverSelection = { type: 'existing', publicId: existingPhotos[initialCoverIdx].publicId };
    }

    selectedMood = fullMemory.mood || '📸';
    isPublic = Boolean(fullMemory.isPublic);
    syncMoodButtons();
    syncVisibilityButtons();
    renderPhotoGrid();

    await loadAlbumsSelect(fullMemory.album?.id || '');
    backdrop.classList.add('open');
    backdrop.querySelector('#mm-input-title').focus();
  }

  function close() {
    if (isSubmitting) return;
    if (backdrop) {
      backdrop.classList.remove('open');
      revokeStagedUrls();
    }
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

    const kept = remainingExisting();
    const finalCount = kept.length + stagedFiles.length;
    if (finalCount < 1) {
      showError('Please attach at least one photo for your memory.');
      return;
    }
    if (finalCount > MAX_PHOTOS) {
      showError(`A memory can have at most ${MAX_PHOTOS} photos.`);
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

    stagedFiles.forEach((item) => {
      formData.append('images', item.file);
    });

    if (editingId) {
      if (removedPublicIds.size > 0) {
        formData.append('removeImagePublicIds', JSON.stringify([...removedPublicIds]));
      }
      if (coverSelection?.type === 'existing') {
        formData.append('coverPublicId', coverSelection.publicId);
      } else if (coverSelection?.type === 'new') {
        const stagedIdx = stagedFiles.findIndex((f) => f.uid === coverSelection.uid);
        formData.append('coverIndex', String(kept.length + Math.max(0, stagedIdx)));
      }
    } else if (coverSelection?.type === 'new') {
      const stagedIdx = stagedFiles.findIndex((f) => f.uid === coverSelection.uid);
      formData.append('coverIndex', String(Math.max(0, stagedIdx)));
    }

    const submitBtn = backdrop.querySelector('#mm-submit');
    const closeBtns = backdrop.querySelectorAll('[data-mm-close]');
    const wasEdit = Boolean(editingId);
    isSubmitting = true;
    closeBtns.forEach((b) => (b.disabled = true));
    setButtonLoading(
      submitBtn,
      true,
      stagedFiles.length > 0
        ? `Uploading ${stagedFiles.length} ${stagedFiles.length === 1 ? 'photo' : 'photos'}...`
        : wasEdit
          ? 'Updating...'
          : 'Saving...'
    );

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
