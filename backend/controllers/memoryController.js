const mongoose = require('mongoose');
const Memory = require('../models/Memory');
const Album = require('../models/Album');
const Comment = require('../models/Comment');
const asyncHandler = require('../utils/asyncHandler');
const { uploadImageBuffer, deleteImage } = require('../config/cloudinary');

const parseBoolean = (val, fallback = true) => {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val;
  return String(val).toLowerCase() === 'true';
};

const formatMemory = (memoryDoc, viewerId = null, commentsCountMap = {}) => {
  const m = memoryDoc.toObject ? memoryDoc.toObject() : memoryDoc;
  const ownerId = m.user && m.user._id ? String(m.user._id) : String(m.user);
  const viewerStr = viewerId ? String(viewerId) : null;
  const likesArr = Array.isArray(m.likes) ? m.likes : [];

  return {
    id: m._id,
    title: m.title,
    description: m.description,
    imageUrl: m.imageUrl,
    imageWidth: m.imageWidth || 0,
    imageHeight: m.imageHeight || 0,
    location: m.location,
    memoryDate: m.memoryDate,
    category: m.category,
    mood: m.mood,
    isPublic: m.isPublic,
    album: m.album
      ? typeof m.album === 'object' && m.album._id
        ? { id: m.album._id, title: m.album.title, category: m.album.category }
        : { id: m.album }
      : null,
    author:
      m.user && typeof m.user === 'object'
        ? {
            id: m.user._id,
            name: m.user.name,
            username: m.user.username,
            avatar: m.user.avatar || '',
          }
        : null,
    likesCount: likesArr.length,
    isLiked: viewerStr ? likesArr.some((id) => String(id) === viewerStr) : false,
    commentsCount: commentsCountMap[String(m._id)] ?? m.commentsCount ?? 0,
    isOwner: viewerStr ? ownerId === viewerStr : false,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
};

const getCommentsCountMap = async (memoryIds) => {
  if (!memoryIds.length) return {};
  const counts = await Comment.aggregate([
    { $match: { memory: { $in: memoryIds.map((id) => new mongoose.Types.ObjectId(id)) } } },
    { $group: { _id: '$memory', count: { $sum: 1 } } },
  ]);
  const map = {};
  counts.forEach((c) => {
    map[String(c._id)] = c.count;
  });
  return map;
};

/**
 * Helper to refresh album cover if empty.
 */
const syncAlbumCover = async (albumId) => {
  if (!albumId) return;
  const latest = await Memory.findOne({ album: albumId }).sort({ createdAt: -1 }).select('imageUrl');
  await Album.findByIdAndUpdate(albumId, { coverImage: latest ? latest.imageUrl : '' });
};

/**
 * @desc    Create a new memory with Cloudinary image upload
 * @route   POST /api/memories
 * @access  Private
 */
const createMemory = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'Please attach an image file for your memory.',
    });
  }

  const { title, description, location, category, mood, memoryDate, album, isPublic } = req.body;

  let validAlbumId = null;
  if (album) {
    const albumDoc = await Album.findOne({ _id: album, user: req.user._id });
    if (!albumDoc) {
      return res.status(404).json({
        success: false,
        message: 'Selected album not found or does not belong to you.',
      });
    }
    validAlbumId = albumDoc._id;
  }

  const uploaded = await uploadImageBuffer(req.file.buffer, 'memory-wall-2/memories');

  let memory;
  try {
    memory = await Memory.create({
      user: req.user._id,
      title: title.trim(),
      description: (description || '').trim(),
      imageUrl: uploaded.url,
      imagePublicId: uploaded.publicId,
      imageWidth: uploaded.width || 0,
      imageHeight: uploaded.height || 0,
      location: (location || '').trim(),
      category: category || 'Everyday',
      mood: mood || '📸',
      memoryDate: memoryDate ? new Date(memoryDate) : new Date(),
      album: validAlbumId,
      isPublic: parseBoolean(isPublic, true),
    });
  } catch (dbError) {
    // Prevent orphaned Cloudinary images if database creation fails
    await deleteImage(uploaded.publicId);
    throw dbError;
  }

  if (validAlbumId) {
    await syncAlbumCover(validAlbumId);
  }

  await memory.populate([
    { path: 'user', select: 'name username avatar' },
    { path: 'album', select: 'title category' },
  ]);

  res.status(201).json({
    success: true,
    message: 'Memory created successfully.',
    memory: formatMemory(memory, req.user._id, {}),
  });
});

/**
 * @desc    Get public memories feed (explore gallery)
 * @route   GET /api/memories/public
 * @access  Public (optionalAuth for like/owner status)
 */
const getPublicMemories = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(40, Math.max(1, parseInt(req.query.limit, 10) || 18));
  const skip = (page - 1) * limit;

  const filter = { isPublic: true };

  if (req.query.category && req.query.category !== 'All') {
    filter.category = req.query.category;
  }

  if (req.query.search && req.query.search.trim()) {
    const safeRegex = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: safeRegex }, { description: safeRegex }, { location: safeRegex }];
  }

  let sortStage = { createdAt: -1 };
  if (req.query.sort === 'oldest') sortStage = { createdAt: 1 };
  if (req.query.sort === 'date') sortStage = { memoryDate: -1, createdAt: -1 };

  const [total, rawMemories] = await Promise.all([
    Memory.countDocuments(filter),
    req.query.sort === 'popular'
      ? Memory.aggregate([
          { $match: filter },
          { $addFields: { likesCountSort: { $size: '$likes' } } },
          { $sort: { likesCountSort: -1, createdAt: -1 } },
          { $skip: skip },
          { $limit: limit },
        ])
      : Memory.find(filter)
          .sort(sortStage)
          .skip(skip)
          .limit(limit)
          .populate('user', 'name username avatar')
          .populate('album', 'title category'),
  ]);

  let memories = rawMemories;
  if (req.query.sort === 'popular' && memories.length) {
    memories = await Memory.populate(memories, [
      { path: 'user', select: 'name username avatar' },
      { path: 'album', select: 'title category' },
    ]);
  }

  const countMap = await getCommentsCountMap(memories.map((m) => m._id));
  const viewerId = req.user ? req.user._id : null;

  res.status(200).json({
    success: true,
    memories: memories.map((m) => formatMemory(m, viewerId, countMap)),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
      hasMore: skip + memories.length < total,
    },
  });
});

/**
 * @desc    Get current user's memories (public & private)
 * @route   GET /api/memories/mine
 * @access  Private
 */
const getMyMemories = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 24));
  const skip = (page - 1) * limit;

  const filter = { user: req.user._id };

  if (req.query.category && req.query.category !== 'All') {
    filter.category = req.query.category;
  }
  if (req.query.visibility === 'public') filter.isPublic = true;
  if (req.query.visibility === 'private') filter.isPublic = false;
  if (req.query.album) {
    if (req.query.album === 'none') {
      filter.album = null;
    } else if (mongoose.Types.ObjectId.isValid(req.query.album)) {
      filter.album = req.query.album;
    }
  }
  if (req.query.search && req.query.search.trim()) {
    const safeRegex = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: safeRegex }, { description: safeRegex }, { location: safeRegex }];
  }

  const [total, memories] = await Promise.all([
    Memory.countDocuments(filter),
    Memory.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('user', 'name username avatar')
      .populate('album', 'title category'),
  ]);

  const countMap = await getCommentsCountMap(memories.map((m) => m._id));

  res.status(200).json({
    success: true,
    memories: memories.map((m) => formatMemory(m, req.user._id, countMap)),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
      hasMore: skip + memories.length < total,
    },
  });
});

/**
 * @desc    Get a single memory by ID (enforces privacy)
 * @route   GET /api/memories/:id
 * @access  Public (if public) / Owner (if private)
 */
const getMemoryById = asyncHandler(async (req, res) => {
  const memory = await Memory.findById(req.params.id)
    .populate('user', 'name username avatar')
    .populate('album', 'title category');

  if (!memory) {
    return res.status(404).json({ success: false, message: 'Memory not found.' });
  }

  const isOwner = req.user && String(memory.user._id) === String(req.user._id);
  if (!memory.isPublic && !isOwner) {
    return res.status(403).json({
      success: false,
      message: 'This memory is private.',
    });
  }

  const countMap = await getCommentsCountMap([memory._id]);

  res.status(200).json({
    success: true,
    memory: formatMemory(memory, req.user ? req.user._id : null, countMap),
  });
});

/**
 * @desc    Update a memory (owner only)
 * @route   PUT /api/memories/:id
 * @access  Private
 */
const updateMemory = asyncHandler(async (req, res) => {
  const memory = await Memory.findById(req.params.id);

  if (!memory) {
    return res.status(404).json({ success: false, message: 'Memory not found.' });
  }

  if (String(memory.user) !== String(req.user._id)) {
    return res.status(403).json({
      success: false,
      message: 'You can only edit your own memories.',
    });
  }

  const previousAlbumId = memory.album ? String(memory.album) : null;

  if (req.body.title !== undefined) memory.title = req.body.title.trim();
  if (req.body.description !== undefined) memory.description = req.body.description.trim();
  if (req.body.location !== undefined) memory.location = req.body.location.trim();
  if (req.body.category !== undefined) memory.category = req.body.category;
  if (req.body.mood !== undefined) memory.mood = req.body.mood;
  if (req.body.memoryDate !== undefined) {
    memory.memoryDate = req.body.memoryDate ? new Date(req.body.memoryDate) : memory.memoryDate;
  }
  if (req.body.isPublic !== undefined) {
    memory.isPublic = parseBoolean(req.body.isPublic, memory.isPublic);
  }

  if (req.body.album !== undefined) {
    if (!req.body.album) {
      memory.album = null;
    } else {
      const albumDoc = await Album.findOne({ _id: req.body.album, user: req.user._id });
      if (!albumDoc) {
        return res.status(404).json({
          success: false,
          message: 'Selected album not found or does not belong to you.',
        });
      }
      memory.album = albumDoc._id;
    }
  }

  let newUploaded = null;
  const oldPublicId = memory.imagePublicId;

  if (req.file) {
    newUploaded = await uploadImageBuffer(req.file.buffer, 'memory-wall-2/memories');
    memory.imageUrl = newUploaded.url;
    memory.imagePublicId = newUploaded.publicId;
    memory.imageWidth = newUploaded.width || 0;
    memory.imageHeight = newUploaded.height || 0;
  }

  try {
    await memory.save();
  } catch (dbError) {
    // Save failed: clean up the newly uploaded orphan while keeping the old image intact
    if (newUploaded?.publicId) {
      await deleteImage(newUploaded.publicId);
    }
    throw dbError;
  }

  // Only delete the old Cloudinary asset AFTER the new URL/publicId are safely persisted
  let previousImageDeleted = false;
  if (newUploaded && oldPublicId && oldPublicId !== newUploaded.publicId) {
    const deleteResult = await deleteImage(oldPublicId);
    previousImageDeleted = deleteResult.deleted;
  }

  const newAlbumId = memory.album ? String(memory.album) : null;
  if (previousAlbumId && previousAlbumId !== newAlbumId) {
    await syncAlbumCover(previousAlbumId);
  }
  if (newAlbumId) {
    await syncAlbumCover(newAlbumId);
  }

  await memory.populate([
    { path: 'user', select: 'name username avatar' },
    { path: 'album', select: 'title category' },
  ]);

  const countMap = await getCommentsCountMap([memory._id]);

  res.status(200).json({
    success: true,
    message: newUploaded
      ? 'Memory and photo updated successfully.'
      : 'Memory updated successfully.',
    imageReplaced: Boolean(newUploaded),
    previousImageDeleted,
    memory: formatMemory(memory, req.user._id, countMap),
  });
});

/**
 * @desc    Delete a memory (owner only) and remove Cloudinary image + comments
 * @route   DELETE /api/memories/:id
 * @access  Private
 */
const deleteMemory = asyncHandler(async (req, res) => {
  const memory = await Memory.findById(req.params.id);

  if (!memory) {
    return res.status(404).json({ success: false, message: 'Memory not found.' });
  }

  if (String(memory.user) !== String(req.user._id)) {
    return res.status(403).json({
      success: false,
      message: 'You can only delete your own memories.',
    });
  }

  const albumId = memory.album;
  const publicId = memory.imagePublicId;

  await Promise.all([
    Comment.deleteMany({ memory: memory._id }),
    Memory.findByIdAndDelete(memory._id),
  ]);

  if (albumId) {
    await syncAlbumCover(albumId);
  }

  const imageDeleteResult = publicId
    ? await deleteImage(publicId)
    : { deleted: false, result: 'no_image' };

  res.status(200).json({
    success: true,
    message: 'Memory deleted successfully.',
    deletedId: memory._id,
    imageDeleted: imageDeleteResult.deleted,
  });
});

/**
 * @desc    Toggle like on a memory
 * @route   POST /api/memories/:id/like
 * @access  Private
 */
const toggleLike = asyncHandler(async (req, res) => {
  const memory = await Memory.findById(req.params.id);

  if (!memory) {
    return res.status(404).json({ success: false, message: 'Memory not found.' });
  }

  const isOwner = String(memory.user) === String(req.user._id);
  if (!memory.isPublic && !isOwner) {
    return res.status(403).json({
      success: false,
      message: 'You cannot like a private memory.',
    });
  }

  const userIdStr = String(req.user._id);
  const index = memory.likes.findIndex((id) => String(id) === userIdStr);
  let isLiked;

  if (index === -1) {
    memory.likes.push(req.user._id);
    isLiked = true;
  } else {
    memory.likes.splice(index, 1);
    isLiked = false;
  }

  await memory.save();

  res.status(200).json({
    success: true,
    isLiked,
    likesCount: memory.likes.length,
  });
});

module.exports = {
  createMemory,
  getPublicMemories,
  getMyMemories,
  getMemoryById,
  updateMemory,
  deleteMemory,
  toggleLike,
  formatMemory,
  syncAlbumCover,
};
