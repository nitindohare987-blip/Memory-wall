/**
 * Memory Wall 2.0 — Frontend Configuration
 * Automatically uses relative /api when served by the Express backend,
 * or falls back to http://localhost:5000/api when opened via a static dev server.
 */
(function () {
  const isLocalStatic =
    window.location.protocol === 'file:' ||
    (['localhost', '127.0.0.1'].includes(window.location.hostname) &&
      window.location.port &&
      window.location.port !== '5000');

  const API_BASE_URL =
    window.MEMORY_WALL_API_URL ||
    (isLocalStatic
  ? 'http://localhost:5000/api'
  : 'https://memory-wall-ve92.onrender.com/api');

  window.MW_CONFIG = {
    API_BASE_URL,
    TOKEN_KEY: 'mw_token_v2',
    USER_KEY: 'mw_user_v2',
    MAX_PHOTOS: 10,
    MAX_FILE_SIZE_BYTES: 5 * 1024 * 1024,
    ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    CATEGORIES: [
      'Travel',
      'Everyday',
      'Friends',
      'Family',
      'Celebration',
      'Nature',
      'Food',
      'Work & Study',
      'Creative',
      'Other',
    ],
    MOODS: ['📸', '❤️', '✨', '🌿', '🏔️', '🌊', '☕', '🎉', '🎓', '🌙'],
  };
})();
