const Memory = require('../models/Memory');
const Album = require('../models/Album');
const asyncHandler = require('../utils/asyncHandler');
const { formatMemory } = require('./memoryController');

/**
 * @desc    Get user dashboard summary (profile, stats, recent memories & albums)
 * @route   GET /api/dashboard
 * @access  Private
 */
const getDashboardSummary = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const [
    totalMemories,
    publicMemories,
    privateMemories,
    totalAlbums,
    likesAgg,
    categoryAgg,
    recentMemoriesRaw,
    recentAlbums,
  ] = await Promise.all([
    Memory.countDocuments({ user: userId }),
    Memory.countDocuments({ user: userId, isPublic: true }),
    Memory.countDocuments({ user: userId, isPublic: false }),
    Album.countDocuments({ user: userId }),
    Memory.aggregate([
      { $match: { user: userId } },
      { $project: { likesCount: { $size: '$likes' } } },
      { $group: { _id: null, total: { $sum: '$likesCount' } } },
    ]),
    Memory.aggregate([
      { $match: { user: userId } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 },
    ]),
    Memory.find({ user: userId })
      .sort({ createdAt: -1 })
      .limit(6)
      .populate('user', 'name username avatar')
      .populate('album', 'title category'),
    Album.find({ user: userId }).sort({ createdAt: -1 }).limit(4),
  ]);

  const totalLikesReceived = likesAgg[0] ? likesAgg[0].total : 0;

  res.status(200).json({
    success: true,
    profile: {
      id: req.user._id,
      name: req.user.name,
      username: req.user.username,
      email: req.user.email,
      bio: req.user.bio,
      avatar: req.user.avatar,
      createdAt: req.user.createdAt,
    },
    stats: {
      totalMemories,
      publicMemories,
      privateMemories,
      totalAlbums,
      totalLikesReceived,
    },
    categories: categoryAgg.map((c) => ({ name: c._id, count: c.count })),
    recentMemories: recentMemoriesRaw.map((m) => formatMemory(m, userId, {})),
    recentAlbums: recentAlbums.map((a) => ({
      id: a._id,
      title: a.title,
      category: a.category,
      coverImage: a.coverImage,
    })),
  });
});

module.exports = { getDashboardSummary };
