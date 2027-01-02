const mongoose = require('mongoose');
const Memory = require('../models/Memory');
const Album = require('../models/Album');
const Comment = require('../models/Comment');
const asyncHandler = require('../utils/asyncHandler');
const { uploadImageBuffer, deleteImage } = require('../config/cloudinary');
const { MAX_PHOTOS_PER_MEMORY } = require('../middleware/uploadMiddleware');

const parseBoolean = (val, fallback = true) => {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val;
  return String(val).toLowerCase() === 'true';
};

/**
 * Normalize a memory's image list, maintaining full backward compatibility
 * with existing single-photo documents where `images` is empty or absent.
 */
const normalizeMemoryImages = (m) => {
  if (Array.isArray(m.images) && m.images.length > 0) {
    return m.images
      .filter((img) => img && img.url && img.publicId)
      .map((img) => ({
        url: img.url,
        publicId: img.publicId,
        width: img.width || 0,
        height: img.height || 0,
      }));
  }
  if (m.imageUrl && m.imagePublicId) {
    return [
      {
        url: m.imageUrl,
        publicId: m.imagePublicId,
        width: m.imageWidth || 0,
        height: m.imageHeight || 0,
      },
    ];
  }
  return [];
};

const clampCoverIndex = (idx, length) => {
  if (!length) return 0;
  const n = Number.parseInt(idx, 10);
  if (Number.isNaN(n) || n < 0) return 0;
  return Math.min(n, length - 1);
};

/**
 * Collect uploaded image files from either `images` (multi-photo) or legacy `image`.
 */
const collectUploadedFiles = (req) => {
  const multi = Array.isArray(req.files?.images) ? req.files.images : [];
  const singleField = Array.isArray(req.files?.image) ? req.files.image : [];
  const legacySingle = req.file ? [req.file] : [];
  return {
    files: [...multi, ...singleField, ...legacySingle],
    isLegacySingleReplace: multi.length === 0 && (singleField.length === 1 || legacySingle.length === 1),
  };
};

const parseRemovePublicIds = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return [...new Set(raw.filter((item) => typeof item === 'string' && item.trim()).map((s) => s.trim()))];
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return [...new Set(parsed.filter((item) => typeof item === 'string' && item.trim()).map((s) => s.trim()))];
      }
    } catch (_) {
      return [];
    }
  }
  return [];
};

/**
 * Upload multiple image buffers sequentially with rollback if any upload fails.
 */
const uploadImagesSafely = async (files) => {
  const uploaded = [];
  try {
    for (const file of files) {
      const result = await uploadImageBuffer(file.buffer, 'memory-wall-2/memories');
      uploaded.push({
        url: result.url,
        publicId: result.publicId,
        width: result.width || 0,
        height: result.height || 0,
      });
    }
    return uploaded;
  } catch (error) {
    if (uploaded.length > 0) {
      await Promise.all(uploaded.map((img) => deleteImage(img.publicId)));
    }
    throw error;
  }
};

const deleteImagesSafely = async (publicIds) => {
  const unique = [...new Set(publicIds.filter((id) => typeof id === 'string' && id.trim()))];
  if (!unique.length) return { deletedCount: 0, total: 0 };
  const results = await Promise.all(unique.map((id) => deleteImage(id)));
  const deletedCount = results.filter((r) => r && r.deleted).length;
  return { deletedCount, total: unique.length };
};

const formatMemory = (memoryDoc, viewerId = null, commentsCountMap = {}) => {
  const m = memoryDoc.toObject ? memoryDoc.toObject() : memoryDoc;
  const ownerId = m.user && m.user._id ? String(m.user._id) : String(m.user);
  const viewerStr = viewerId ? String(viewerId) : null;
  const isOwner = viewerStr ? ownerId === viewerStr : false;
  const likesArr = Array.isArray(m.likes) ? m.likes : [];

  const allImages = normalizeMemoryImages(m);
  const coverIndex = clampCoverIndex(m.coverImageIndex ?? 0, allImages.length);
  const coverImage = allImages[coverIndex] || {
    url: m.imageUrl || '',
    width: m.imageWidth || 0,
    height: m.imageHeight || 0,
  };

  return {
    id: m._id,
    title: m.title,
    description: m.description,
    // Cover image mirrored on top-level fields for full backward compatibility
    imageUrl: coverImage.url,
    imageWidth: coverImage.width || 0,
    imageHeight: coverImage.height || 0,
    coverIndex,
    imageCount: allImages.length,
    // Expose publicId only to the owner for safe editing/removal
    images: allImages.map((img) =>
      isOwner
        ? { url: img.url, publicId: img.publicId, width: img.width || 0, height: img.height || 0 }
        : { url: img.url, width: img.width || 0, height: img.height || 0 }
    ),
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
    isOwner,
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
 * Helper to refresh album cover from latest memory's cover photo.
 */
const syncAlbumCover = async (albumId) => {
  if (!albumId) return;
  const latest = await Memory.findOne({ album: albumId }).sort({ createdAt: -1 }).select('imageUrl');
  await Album.findByIdAndUpdate(albumId, { coverImage: latest ? latest.imageUrl : '' });
};

/**
 * @desc    Create a new memory (1–10 photos) with Cloudinary uploads
 * @route   POST /api/memories
 * @access  Private
 */
const createMemory = asyncHandler(async (req, res) => {
  const { files } = collectUploadedFiles(req);

  if (files.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Please attach at least one photo for your memory.',
    });
  }

  if (files.length > MAX_PHOTOS_PER_MEMORY) {
    return res.status(400).json({
      success: false,
      message: `You can upload at most ${MAX_PHOTOS_PER_MEMORY} photos per memory.`,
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

  const uploadedImages = await uploadImagesSafely(files);
  const coverIndex = clampCoverIndex(req.body.coverIndex ?? 0, uploadedImages.length);
  const cover = uploadedImages[coverIndex];

  let memory;
  try {
    memory = await Memory.create({
      user: req.user._id,
      title: title.trim(),
      description: (description || '').trim(),
      images: uploadedImages,
      coverImageIndex: coverIndex,
      imageUrl: cover.url,
      imagePublicId: cover.publicId,
      imageWidth: cover.width || 0,
      imageHeight: cover.height || 0,
      location: (location || '').trim(),
      category: category || 'Everyday',
      mood: mood || '📸',
      memoryDate: memoryDate ? new Date(memoryDate) : new Date(),
      album: validAlbumId,
      isPublic: parseBoolean(isPublic, true),
    });
  } catch (dbError) {
    // Prevent orphaned Cloudinary images if database creation fails
    await deleteImagesSafely(uploadedImages.map((img) => img.publicId));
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
    message:
      uploadedImages.length === 1
        ? 'Memory created successfully.'
        : `Memory created with ${uploadedImages.length} photos.`,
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
 * @desc    Update a memory (owner only) — supports adding photos, removing individual photos,
 *          changing cover photo, and legacy single-photo replacement via `image`.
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

  const existingImages = normalizeMemoryImages(memory);
  const existingPublicIds = new Set(existingImages.map((img) => img.publicId));
  const previousCoverIdx = clampCoverIndex(memory.coverImageIndex ?? 0, existingImages.length);
  const previousCoverPublicId = existingImages[previousCoverIdx]?.publicId || memory.imagePublicId;

  const { files: incomingFiles, isLegacySingleReplace } = collectUploadedFiles(req);
  const requestedRemovals = parseRemovePublicIds(req.body.removeImagePublicIds);
  const removalSet = new Set(requestedRemovals.filter((id) => existingPublicIds.has(id)));

  // Legacy single-file replace: when a caller sends a single file under `image`
  // with no `images` array and no explicit removal list, replace the current cover photo.
  const replaceCoverMode =
    isLegacySingleReplace && requestedRemovals.length === 0 && !req.body.coverPublicId;

  let remainingImages;
  if (replaceCoverMode) {
    if (previousCoverPublicId && existingPublicIds.has(previousCoverPublicId)) {
      removalSet.add(previousCoverPublicId);
    }
    remainingImages = existingImages.filter((img) => !removalSet.has(img.publicId));
  } else {
    remainingImages = existingImages.filter((img) => !removalSet.has(img.publicId));
  }

  const finalCount = remainingImages.length + incomingFiles.length;
  if (finalCount < 1) {
    return res.status(400).json({
      success: false,
      message: 'A memory must keep at least one photo.',
    });
  }
  if (finalCount > MAX_PHOTOS_PER_MEMORY) {
    return res.status(400).json({
      success: false,
      message: `A memory can have at most ${MAX_PHOTOS_PER_MEMORY} photos. Remove some existing photos before adding more.`,
    });
  }

  // Update metadata fields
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

  // Upload new images (with automatic rollback if any single upload fails)
  const newlyUploaded = incomingFiles.length > 0 ? await uploadImagesSafely(incomingFiles) : [];

  const finalImages = replaceCoverMode
    ? [...newlyUploaded, ...remainingImages]
    : [...remainingImages, ...newlyUploaded];

  // Resolve cover image index
  let nextCoverIndex = 0;
  if (req.body.coverPublicId) {
    const matchIdx = finalImages.findIndex((img) => img.publicId === req.body.coverPublicId);
    if (matchIdx !== -1) {
      nextCoverIndex = matchIdx;
    } else if (req.body.coverIndex !== undefined && req.body.coverIndex !== '') {
      nextCoverIndex = clampCoverIndex(req.body.coverIndex, finalImages.length);
    }
  } else if (req.body.coverIndex !== undefined && req.body.coverIndex !== '') {
    nextCoverIndex = clampCoverIndex(req.body.coverIndex, finalImages.length);
  } else if (!replaceCoverMode && previousCoverPublicId) {
    const retainedIdx = finalImages.findIndex((img) => img.publicId === previousCoverPublicId);
    nextCoverIndex = retainedIdx !== -1 ? retainedIdx : 0;
  }

  const cover = finalImages[nextCoverIndex];
  memory.images = finalImages;
  memory.coverImageIndex = nextCoverIndex;
  memory.imageUrl = cover.url;
  memory.imagePublicId = cover.publicId;
  memory.imageWidth = cover.width || 0;
  memory.imageHeight = cover.height || 0;

  try {
    await memory.save();
  } catch (dbError) {
    // Save failed: clean up ONLY newly uploaded orphans while keeping all existing photos intact
    if (newlyUploaded.length > 0) {
      await deleteImagesSafely(newlyUploaded.map((img) => img.publicId));
    }
    throw dbError;
  }

  // Only delete removed Cloudinary assets AFTER the DB save succeeds
  const finalPublicIdSet = new Set(finalImages.map((img) => img.publicId));
  const publicIdsToDelete = [...removalSet].filter((id) => !finalPublicIdSet.has(id));
  const deleteResult = await deleteImagesSafely(publicIdsToDelete);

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
    message:
      newlyUploaded.length > 0 && publicIdsToDelete.length > 0
        ? 'Memory and photos updated successfully.'
        : newlyUploaded.length > 0
          ? `Memory updated with ${newlyUploaded.length} new ${newlyUploaded.length === 1 ? 'photo' : 'photos'}.`
          : publicIdsToDelete.length > 0
            ? 'Memory updated and removed photos cleaned up.'
            : 'Memory updated successfully.',
    addedCount: newlyUploaded.length,
    removedCount: publicIdsToDelete.length,
    imageReplaced: Boolean(newlyUploaded.length > 0 && publicIdsToDelete.length > 0),
    previousImageDeleted: deleteResult.deletedCount > 0,
    previousImagesDeleted: deleteResult.deletedCount,
    memory: formatMemory(memory, req.user._id, countMap),
  });
});

/**
 * @desc    Delete a memory (owner only) and remove all Cloudinary images + comments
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
  const allPublicIds = normalizeMemoryImages(memory).map((img) => img.publicId);
  if (memory.imagePublicId && !allPublicIds.includes(memory.imagePublicId)) {
    allPublicIds.push(memory.imagePublicId);
  }

  await Promise.all([
    Comment.deleteMany({ memory: memory._id }),
    Memory.findByIdAndDelete(memory._id),
  ]);

  if (albumId) {
    await syncAlbumCover(albumId);
  }

  const deleteResult = await deleteImagesSafely(allPublicIds);

  res.status(200).json({
    success: true,
    message: 'Memory deleted successfully.',
    deletedId: memory._id,
    imageDeleted: deleteResult.deletedCount > 0,
    imagesDeleted: deleteResult.deletedCount,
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
  normalizeMemoryImages,
  syncAlbumCover,
};
