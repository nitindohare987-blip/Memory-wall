const express = require('express');
const router = express.Router();
const { deleteComment } = require('../controllers/commentController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validateMiddleware');
const { mongoIdParam } = require('../utils/validators');

router.delete('/:id', protect, mongoIdParam('id'), validate, deleteComment);

module.exports = router;
