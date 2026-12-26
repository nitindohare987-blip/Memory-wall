const Comment = require('../models/Comment');
const Memory = require('../models/Memory');
const asyncHandler = require('../utils/asyncHandler');

const formatComment = (doc, memoryOwnerId, viewerId) => {
  const c = doc.toObject ? doc.toObject() : doc;
  const authorId = c.user && c.user._id ? String(c.user._id) : String(c.user);
  const viewerStr = viewerId ? String(viewerId) : null;

  return {
    id: c._id,
    memoryId: c.memory,
    text: c.text,
    author:
      c.user && typeof c.user === 'object'
        ? {
            id: c.user._id,
            name: c.user.name,
            username: c.user.username,
            avatar: c.user.avatar || '',
          }
        : null,
    canDelete: viewerStr ? authorId === viewerStr || String(memoryOwnerId) === viewerStr : false,
    createdAt: c.createdAt,
  };
};

/**
 * @desc    Get comments for a memory
 * @route   GET /api/memories/:memoryId/comments
 * @access  Public (if memory public) / Owner (if private)
 */
const getComments = asyncHandler(async (req, res) => {
  const memory = await Memory.findById(req.params.memoryId).select('user isPublic');
  if (!memory) {
    return res.status(404).json({ success: false, message: 'Memory not found.' });
  }

  const isOwner = req.user && String(memory.user) === String(req.user._id);
  if (!memory.isPublic && !isOwner) {
    return res.status(403).json({ success: false, message: 'This memory is private.' });
  }

  const comments = await Comment.find({ memory: memory._id })
    .sort({ createdAt: -1 })
    .populate('user', 'name username avatar');

  res.status(200).json({
    success: true,
    comments: comments.map((c) => formatComment(c, memory.user, req.user ? req.user._id : null)),
  });
});

/**
 * @desc    Add a comment to a memory
 * @route   POST /api/memories/:memoryId/comments
 * @access  Private
 */
const addComment = asyncHandler(async (req, res) => {
  const memory = await Memory.findById(req.params.memoryId).select('user isPublic');
  if (!memory) {
    return res.status(404).json({ success: false, message: 'Memory not found.' });
  }

  const isOwner = String(memory.user) === String(req.user._id);
  if (!memory.isPublic && !isOwner) {
    return res.status(403).json({
      success: false,
      message: 'You cannot comment on a private memory.',
    });
  }

  const comment = await Comment.create({
    memory: memory._id,
    user: req.user._id,
    text: req.body.text.trim(),
  });

  await comment.populate('user', 'name username avatar');

  res.status(201).json({
    success: true,
    message: 'Comment posted.',
    comment: formatComment(comment, memory.user, req.user._id),
  });
});

/**
 * @desc    Delete a comment (comment author or memory owner)
 * @route   DELETE /api/comments/:id
 * @access  Private
 */
const deleteComment = asyncHandler(async (req, res) => {
  const comment = await Comment.findById(req.params.id);
  if (!comment) {
    return res.status(404).json({ success: false, message: 'Comment not found.' });
  }

  const memory = await Memory.findById(comment.memory).select('user');
  const isCommentAuthor = String(comment.user) === String(req.user._id);
  const isMemoryOwner = memory && String(memory.user) === String(req.user._id);

  if (!isCommentAuthor && !isMemoryOwner) {
    return res.status(403).json({
      success: false,
      message: 'You do not have permission to delete this comment.',
    });
  }

  await Comment.findByIdAndDelete(comment._id);

  res.status(200).json({
    success: true,
    message: 'Comment deleted.',
  });
});

module.exports = { getComments, addComment, deleteComment };
