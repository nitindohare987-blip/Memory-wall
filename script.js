

  var memories = [];
  var selectedEmoji = '📸';

  function loadMemories() {
    var raw = localStorage.getItem('memories_v1');
    if (raw) {
      try { memories = JSON.parse(raw); } catch(e) { memories = []; }
    }
    renderAll();
  }

  function saveMemories() {
    localStorage.setItem('memories_v1', JSON.stringify(memories));
  }

  function openModal() {
    document.getElementById('overlay').classList.add('open');
    document.getElementById('f-name').focus();
  }

  function closeModal() {
    document.getElementById('overlay').classList.remove('open');
  }

  function overlayClick(e) {
    if (e.target === document.getElementById('overlay')) closeModal();
  }

  function pickEmoji(btn) {
    var all = document.querySelectorAll('.emoji-btn');
    for (var i = 0; i < all.length; i++) all[i].classList.remove('selected');
    btn.classList.add('selected');
    selectedEmoji = btn.getAttribute('data-emoji');
  }

  function previewImg(url) {
    var el = document.getElementById('img-preview');
    if (url && url.startsWith('http')) {
      el.src = url;
      el.style.display = 'block';
      el.onerror = function() { el.style.display = 'none'; };
    } else {
      el.style.display = 'none';
    }
  }

  function submitMemory() {
    var name  = document.getElementById('f-name').value.trim();
    var title = document.getElementById('f-title').value.trim();
    var desc  = document.getElementById('f-desc').value.trim();
    var loc   = document.getElementById('f-loc').value.trim();
    var date  = document.getElementById('f-date').value;
    var img   = document.getElementById('f-img').value.trim();

    if (!name) { alert('Please enter your name!'); return; }
    if (!title) { alert('Please enter a memory title!'); return; }

    var memory = {
      id: Date.now(),
      name: name,
      title: title,
      desc: desc,
      loc: loc,
      date: date,
      img: img,
      emoji: selectedEmoji
    };

    memories.unshift(memory);
    saveMemories();
    renderAll();
    closeModal();
    clearForm();
  }

  function clearForm() {
    document.getElementById('f-name').value = '';
    document.getElementById('f-title').value = '';
    document.getElementById('f-desc').value = '';
    document.getElementById('f-loc').value = '';
    document.getElementById('f-date').value = '';
    document.getElementById('f-img').value = '';
    document.getElementById('img-preview').style.display = 'none';
    var all = document.querySelectorAll('.emoji-btn');
    for (var i = 0; i < all.length; i++) all[i].classList.remove('selected');
    all[0].classList.add('selected');
    selectedEmoji = '📸';
  }

  function deleteMemory(id) {
    if (!confirm('Remove this memory?')) return;
    memories = memories.filter(function(m) { return m.id !== id; });
    saveMemories();
    renderAll();
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    var parts = dateStr.split('-');
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return months[parseInt(parts[1],10)-1] + ' ' + parts[2] + ', ' + parts[0];
  }

  function renderAll() {
    var grid = document.getElementById('grid');
    var empty = document.getElementById('empty');
    grid.innerHTML = '';

    if (memories.length === 0) {
      empty.classList.add('show');
      return;
    }

    empty.classList.remove('show');

    for (var i = 0; i < memories.length; i++) {
      var m = memories[i];
      var card = document.createElement('div');
      card.className = 'card';
      card.style.animationDelay = (i * 0.06) + 's';

      var imgHtml = '';
      if (m.img) {
        imgHtml = '<div class="card-img-wrap"><img src="' + escHtml(m.img) + '" alt="" onerror="this.parentElement.style.display=\'none\'"></div>';
      } else {
        imgHtml = '<div class="card-no-img">' + m.emoji + '</div>';
      }

      var locHtml = m.loc ? '<span class="card-location">📍 ' + escHtml(m.loc) + '</span>' : '';
      var dateHtml = m.date ? '<div class="card-date">' + formatDate(m.date) + '</div>' : '';
      var descHtml = m.desc ? '<p class="card-desc">' + escHtml(m.desc) + '</p>' : '';

      var emojiBadge = m.img ? '<div class="card-emoji-badge">' + m.emoji + '</div>' : '';

      card.innerHTML =
        imgHtml +
        '<div class="card-body">' +
          emojiBadge +
          '<div class="card-title">' + escHtml(m.title) + '</div>' +
          descHtml +
          dateHtml +
        '</div>' +
        '<div class="card-footer">' +
          '<span class="card-author">' + escHtml(m.name) + '</span>' +
          '<div style="display:flex;align-items:center;gap:4px;">' +
            locHtml +
            '<button class="card-delete" title="Delete" onclick="deleteMemory(' + m.id + ')">✕</button>' +
          '</div>' +
        '</div>';

      grid.appendChild(card);
    }
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g,'&amp;')
      .replace(/</g,'&lt;')
      .replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;');
  }

  loadMemories();

  // ================= AUTH =================
var isLogin = true;
var currentUser = null;

// ================= MEMORY DATA =================
var memories = [];
var selectedEmoji = '📸';

// ================= INIT =================
function init() {
  checkLogin();
  loadMemories();
}
window.onload = init;

// ================= AUTH FUNCTIONS =================
function toggleAuthMode() {
  isLogin = !isLogin;

  document.getElementById('auth-title').innerText = isLogin ? "Login" : "Sign Up";
  document.getElementById('auth-btn').innerText = isLogin ? "Login" : "Sign Up";

  document.getElementById('toggle-auth').innerText =
    isLogin ? "Don't have an account? Sign up" : "Already have an account? Login";
}

function handleAuth() {
  var username = document.getElementById('auth-username').value.trim();
  var password = document.getElementById('auth-password').value.trim();

  if (!username || !password) {
    alert("Fill all fields!");
    return;
  }

  var users = JSON.parse(localStorage.getItem('users') || "{}");

  if (isLogin) {
    // LOGIN
    if (users[username] && users[username] === password) {
      currentUser = username;
      localStorage.setItem('currentUser', username);
      startApp();
    } else {
      alert("Invalid credentials!");
    }
  } else {
    // SIGNUP
    if (users[username]) {
      alert("User already exists!");
      return;
    }

    users[username] = password;
    localStorage.setItem('users', JSON.stringify(users));

    alert("Signup successful! Now login.");
    toggleAuthMode();
  }
}

function startApp() {
  document.getElementById('auth-screen').style.display = 'none';
}

function checkLogin() {
  var user = localStorage.getItem('currentUser');
  if (user) {
    currentUser = user;
    startApp();
  }
}

// ================= MEMORY FUNCTIONS =================
function loadMemories() {
  var raw = localStorage.getItem('memories_v1');
  if (raw) {
    try { memories = JSON.parse(raw); } catch(e) { memories = []; }
  }
  renderAll();
}

function saveMemories() {
  localStorage.setItem('memories_v1', JSON.stringify(memories));
}

function openModal() {
  document.getElementById('overlay').classList.add('open');
  document.getElementById('f-name').focus();
}

function closeModal() {
  document.getElementById('overlay').classList.remove('open');
}

function overlayClick(e) {
  if (e.target === document.getElementById('overlay')) closeModal();
}

function pickEmoji(btn) {
  var all = document.querySelectorAll('.emoji-btn');
  for (var i = 0; i < all.length; i++) all[i].classList.remove('selected');
  btn.classList.add('selected');
  selectedEmoji = btn.getAttribute('data-emoji');
}

function previewImg(url) {
  var el = document.getElementById('img-preview');
  if (/^https?:\/\//.test(url)) {
    el.src = url;
    el.style.display = 'block';
    el.onerror = function() { el.style.display = 'none'; };
  } else {
    el.style.display = 'none';
  }
}

function submitMemory() {
  if (!currentUser) {
    alert("Login required!");
    return;
  }

  var name  = document.getElementById('f-name').value.trim();
  var title = document.getElementById('f-title').value.trim();
  var desc  = document.getElementById('f-desc').value.trim();
  var loc   = document.getElementById('f-loc').value.trim();
  var date  = document.getElementById('f-date').value;
  var img   = document.getElementById('f-img').value.trim();

  if (!name) { alert('Please enter your name!'); return; }
  if (!title) { alert('Please enter a memory title!'); return; }

  var memory = {
    id: Date.now(),
    name: name,
    title: title,
    desc: desc,
    loc: loc,
    date: date,
    img: img,
    emoji: selectedEmoji,
    user: currentUser
  };

  memories.unshift(memory);
  saveMemories();
  renderAll();
  closeModal();
  clearForm();
}

function clearForm() {
  document.getElementById('f-name').value = '';
  document.getElementById('f-title').value = '';
  document.getElementById('f-desc').value = '';
  document.getElementById('f-loc').value = '';
  document.getElementById('f-date').value = '';
  document.getElementById('f-img').value = '';
  document.getElementById('img-preview').style.display = 'none';

  var all = document.querySelectorAll('.emoji-btn');
  for (var i = 0; i < all.length; i++) all[i].classList.remove('selected');
  all[0].classList.add('selected');
  selectedEmoji = '📸';
}

function deleteMemory(id) {
  if (!confirm('Remove this memory?')) return;
  memories = memories.filter(function(m) { return m.id !== id; });
  saveMemories();
  renderAll();
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  var parts = dateStr.split('-');
  var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return months[parseInt(parts[1],10)-1] + ' ' + parts[2] + ', ' + parts[0];
}

function renderAll() {
  var grid = document.getElementById('grid');
  var empty = document.getElementById('empty');
  grid.innerHTML = '';

  if (!memories || memories.length === 0) {
    empty.classList.add('show');
    return;
  }

  empty.classList.remove('show');

  for (var i = 0; i < memories.length; i++) {
    var m = memories[i];
    var card = document.createElement('div');
    card.className = 'card';
    card.style.animationDelay = (i * 0.05) + 's';

    var imgHtml = '';
    if (m.img) {
      imgHtml = '<div class="card-img-wrap"><img src="' + escHtml(m.img) + '" onerror="this.parentElement.style.display=\'none\'"></div>';
    } else {
      imgHtml = '<div class="card-no-img">' + m.emoji + '</div>';
    }

    var locHtml = m.loc ? '<span class="card-location">📍 ' + escHtml(m.loc) + '</span>' : '';
    var dateHtml = m.date ? '<div class="card-date">' + formatDate(m.date) + '</div>' : '';
    var descHtml = m.desc ? '<p class="card-desc">' + escHtml(m.desc) + '</p>' : '';

    var deleteBtn = (m.user === currentUser)
      ? '<button class="card-delete" onclick="deleteMemory(' + m.id + ')">✕</button>'
      : '';

    var emojiBadge = m.img ? '<div class="card-emoji-badge">' + m.emoji + '</div>' : '';

    card.innerHTML =
      imgHtml +
      '<div class="card-body">' +
        emojiBadge +
        '<div class="card-title">' + escHtml(m.title) + '</div>' +
        descHtml +
        dateHtml +
      '</div>' +
      '<div class="card-footer">' +
        '<span class="card-author">' + escHtml(m.name) + '</span>' +
        '<div style="display:flex;align-items:center;gap:4px;">' +
          locHtml +
          deleteBtn +
        '</div>' +
      '</div>';

    grid.appendChild(card);
  }
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}