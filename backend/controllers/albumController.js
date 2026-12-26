const Album = require('../models/Album');
const Memory = require('../models/Memory');
const asyncHandler = require('../utils/asyncHandler');
const { formatMemory, syncAlbumCover } = require('./memoryController');

/**
 * @desc    Create a new album
 * @route   POST /api/albums
 * @access  Private
 */
const createAlbum = asyncHandler(async (req, res) => {
  const { title, description, category } = req.body;

  const album = await Album.create({
    user: req.user._id,
    title: title.trim(),
    description: (description || '').trim(),
    category: category || 'Everyday',
  });

  res.status(201).json({
    success: true,
    message: 'Album created successfully.',
    album: {
      id: album._id,
      title: album.title,
      description: album.description,
      category: album.category,
      coverImage: album.coverImage,
      memoryCount: 0,
      previews: [],
      createdAt: album.createdAt,
      updatedAt: album.updatedAt,
    },
  });
});

/**
 * @desc    Get all albums owned by the logged-in user
 * @route   GET /api/albums
 * @access  Private
 */
const getAlbums = asyncHandler(async (req, res) => {
  const filter = { user: req.user._id };
  if (req.query.category && req.query.category !== 'All') {
    filter.category = req.query.category;
  }

  const albums = await Album.find(filter).sort({ createdAt: -1 });
  const albumIds = albums.map((a) => a._id);

  // Fetch counts and up to 3 preview images per album
  const memoryStats = await Memory.aggregate([
    { $match: { user: req.user._id, album: { $in: albumIds } } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$album',
        count: { $sum: 1 },
        previews: { $push: '$imageUrl' },
      },
    },
  ]);

  const statsMap = {};
  memoryStats.forEach((s) => {
    statsMap[String(s._id)] = {
      count: s.count,
      previews: s.previews.slice(0, 3),
    };
  });

  const payload = albums.map((album) => {
    const stat = statsMap[String(album._id)] || { count: 0, previews: [] };
    return {
      id: album._id,
      title: album.title,
      description: album.description,
      category: album.category,
      coverImage: album.coverImage || stat.previews[0] || '',
      memoryCount: stat.count,
      previews: stat.previews,
      createdAt: album.createdAt,
      updatedAt: album.updatedAt,
    };
  });

  res.status(200).json({
    success: true,
    albums: payload,
  });
});

/**
 * @desc    Get a single album and its memories
 * @route   GET /api/albums/:id
 * @access  Private (owner only)
 */
const getAlbumById = asyncHandler(async (req, res) => {
  const album = await Album.findById(req.params.id);

  if (!album) {
    return res.status(404).json({ success: false, message: 'Album not found.' });
  }

  if (String(album.user) !== String(req.user._id)) {
    return res.status(403).json({ success: false, message: 'Access denied to this album.' });
  }

  const memories = await Memory.find({ album: album._id, user: req.user._id })
    .sort({ createdAt: -1 })
    .populate('user', 'name username avatar')
    .populate('album', 'title category');

  res.status(200).json({
    success: true,
    album: {
      id: album._id,
      title: album.title,
      description: album.description,
      category: album.category,
      coverImage: album.coverImage || (memories[0] ? memories[0].imageUrl : ''),
      memoryCount: memories.length,
      createdAt: album.createdAt,
      updatedAt: album.updatedAt,
    },
    memories: memories.map((m) => formatMemory(m, req.user._id, {})),
  });
});

/**
 * @desc    Update album metadata
 * @route   PUT /api/albums/:id
 * @access  Private (owner only)
 */
const updateAlbum = asyncHandler(async (req, res) => {
  const album = await Album.findById(req.params.id);

  if (!album) {
    return res.status(404).json({ success: false, message: 'Album not found.' });
  }

  if (String(album.user) !== String(req.user._id)) {
    return res.status(403).json({ success: false, message: 'You can only edit your own albums.' });
  }

  if (req.body.title !== undefined) album.title = req.body.title.trim();
  if (req.body.description !== undefined) album.description = req.body.description.trim();
  if (req.body.category !== undefined) album.category = req.body.category;

  await album.save();
  const memoryCount = await Memory.countDocuments({ album: album._id, user: req.user._id });

  res.status(200).json({
    success: true,
    message: 'Album updated successfully.',
    album: {
      id: album._id,
      title: album.title,
      description: album.description,
      category: album.category,
      coverImage: album.coverImage,
      memoryCount,
      createdAt: album.createdAt,
      updatedAt: album.updatedAt,
    },
  });
});

/**
 * @desc    Delete an album (safely unlinks memories without deleting photos)
 * @route   DELETE /api/albums/:id
 * @access  Private (owner only)
 */
const deleteAlbum = asyncHandler(async (req, res) => {
  const album = await Album.findById(req.params.id);

  if (!album) {
    return res.status(404).json({ success: false, message: 'Album not found.' });
  }

  if (String(album.user) !== String(req.user._id)) {
    return res.status(403).json({ success: false, message: 'You can only delete your own albums.' });
  }

  await Promise.all([
    Memory.updateMany({ album: album._id, user: req.user._id }, { $set: { album: null } }),
    Album.findByIdAndDelete(album._id),
  ]);

  res.status(200).json({
    success: true,
    message: 'Album deleted. Your memories remain safely in your library.',
  });
});

/**
 * @desc    Add a memory to an album
 * @route   POST /api/albums/:id/memories
 * @access  Private (owner only)
 */
const addMemoryToAlbum = asyncHandler(async (req, res) => {
  const { memoryId } = req.body;
  if (!memoryId) {
    return res.status(400).json({ success: false, message: 'memoryId is required.' });
  }

  const [album, memory] = await Promise.all([
    Album.findOne({ _id: req.params.id, user: req.user._id }),
    Memory.findOne({ _id: memoryId, user: req.user._id }),
  ]);

  if (!album) {
    return res.status(404).json({ success: false, message: 'Album not found.' });
  }
  if (!memory) {
    return res.status(404).json({ success: false, message: 'Memory not found.' });
  }

  const oldAlbumId = memory.album ? String(memory.album) : null;
  memory.album = album._id;
  await memory.save();

  if (oldAlbumId && oldAlbumId !== String(album._id)) {
    await syncAlbumCover(oldAlbumId);
  }
  await syncAlbumCover(album._id);

  res.status(200).json({
    success: true,
    message: `Added "${memory.title}" to "${album.title}".`,
  });
});

/**
 * @desc    Remove a memory from an album
 * @route   DELETE /api/albums/:id/memories/:memoryId
 * @access  Private (owner only)
 */
const removeMemoryFromAlbum = asyncHandler(async (req, res) => {
  const memory = await Memory.findOne({
    _id: req.params.memoryId,
    album: req.params.id,
    user: req.user._id,
  });

  if (!memory) {
    return res.status(404).json({ success: false, message: 'Memory not found in this album.' });
  }

  memory.album = null;
  await memory.save();
  await syncAlbumCover(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Memory removed from album.',
  });
});

module.exports = {
  createAlbum,
  getAlbums,
  getAlbumById,
  updateAlbum,
  deleteAlbum,
  addMemoryToAlbum,
  removeMemoryFromAlbum,
};
