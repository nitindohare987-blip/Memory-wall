const express = require('express');
const router = express.Router();
const {
  createMemory,
  getPublicMemories,
  getMyMemories,
  getMemoryById,
  updateMemory,
  deleteMemory,
  toggleLike,
} = require('../controllers/memoryController');
const { getComments, addComment } = require('../controllers/commentController');
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const { uploadMemoryImages } = require('../middleware/uploadMiddleware');
const validate = require('../middleware/validateMiddleware');
const {
  createMemoryRules,
  updateMemoryRules,
  commentRules,
  mongoIdParam,
} = require('../utils/validators');

// Public & personal feeds (placed before /:id so they don't match as ObjectId)
router.get('/public', optionalAuth, getPublicMemories);
router.get('/mine', protect, getMyMemories);

// Create memory (supports up to 10 photos via "images" or legacy single "image")
router.post('/', protect, uploadMemoryImages, createMemoryRules, validate, createMemory);

// Single memory operations
router.get('/:id', optionalAuth, mongoIdParam('id'), validate, getMemoryById);
router.put('/:id', protect, uploadMemoryImages, updateMemoryRules, validate, updateMemory);
router.delete('/:id', protect, mongoIdParam('id'), validate, deleteMemory);

// Likes
router.post('/:id/like', protect, mongoIdParam('id'), validate, toggleLike);

// Comments nested under memories
router.get('/:memoryId/comments', optionalAuth, mongoIdParam('memoryId'), validate, getComments);
router.post('/:memoryId/comments', protect, commentRules, validate, addComment);

module.exports = router;
