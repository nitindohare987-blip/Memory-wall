const express = require('express');
const router = express.Router();
const {
  createAlbum,
  getAlbums,
  getAlbumById,
  updateAlbum,
  deleteAlbum,
  addMemoryToAlbum,
  removeMemoryFromAlbum,
} = require('../controllers/albumController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validateMiddleware');
const { createAlbumRules, updateAlbumRules, mongoIdParam } = require('../utils/validators');

router.use(protect);

router.route('/')
  .get(getAlbums)
  .post(createAlbumRules, validate, createAlbum);

router.route('/:id')
  .get(mongoIdParam('id'), validate, getAlbumById)
  .put(updateAlbumRules, validate, updateAlbum)
  .delete(mongoIdParam('id'), validate, deleteAlbum);

router.post('/:id/memories', mongoIdParam('id'), validate, addMemoryToAlbum);
router.delete(
  '/:id/memories/:memoryId',
  mongoIdParam('id'),
  mongoIdParam('memoryId'),
  validate,
  removeMemoryFromAlbum
);

module.exports = router;
