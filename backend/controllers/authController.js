const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { sendAuthResponse } = require('../utils/generateToken');
const { uploadImageBuffer, deleteImage } = require('../config/cloudinary');

/**
 * @desc    Register a new user
 * @route   POST /api/auth/register
 * @access  Public
 */
const register = asyncHandler(async (req, res) => {
  const { name, username, email, password } = req.body;

  const normalizedEmail = email.toLowerCase().trim();
  const normalizedUsername = username.toLowerCase().trim();

  const existing = await User.findOne({
    $or: [{ email: normalizedEmail }, { username: normalizedUsername }],
  });

  if (existing) {
    const field = existing.email === normalizedEmail ? 'email' : 'username';
    return res.status(409).json({
      success: false,
      message: `An account with that ${field} already exists.`,
    });
  }

  const user = await User.create({
    name: name.trim(),
    username: normalizedUsername,
    email: normalizedEmail,
    password,
  });

  sendAuthResponse(res, 201, user);
});

/**
 * @desc    Authenticate user & get token
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = asyncHandler(async (req, res) => {
  const identifier = (req.body.identifier || req.body.email || '').toLowerCase().trim();
  const { password } = req.body;

  const user = await User.findOne({
    $or: [{ email: identifier }, { username: identifier }],
  }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email/username or password.',
    });
  }

  sendAuthResponse(res, 200, user);
});

/**
 * @desc    Logout user (clears auth cookie)
 * @route   POST /api/auth/logout
 * @access  Public
 */
const logout = asyncHandler(async (req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  });

  res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
});

/**
 * @desc    Get current logged-in user
 * @route   GET /api/auth/me
 * @access  Private
 */
const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      username: req.user.username,
      email: req.user.email,
      bio: req.user.bio,
      avatar: req.user.avatar,
      createdAt: req.user.createdAt,
    },
  });
});

/**
 * @desc    Update current user profile (name, bio, optional avatar)
 * @route   PUT /api/auth/profile
 * @access  Private
 */
const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+avatarPublicId');
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }

  if (typeof req.body.name === 'string') {
    user.name = req.body.name.trim();
  }
  if (typeof req.body.bio === 'string') {
    user.bio = req.body.bio.trim();
  }

  if (req.file) {
    const uploaded = await uploadImageBuffer(req.file.buffer, 'memory-wall-2/avatars');
    if (user.avatarPublicId) {
      await deleteImage(user.avatarPublicId);
    }
    user.avatar = uploaded.url;
    user.avatarPublicId = uploaded.publicId;
  }

  await user.save();

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    user: {
      id: user._id,
      name: user.name,
      username: user.username,
      email: user.email,
      bio: user.bio,
      avatar: user.avatar,
      createdAt: user.createdAt,
    },
  });
});

module.exports = { register, login, logout, getMe, updateProfile };
