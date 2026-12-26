const jwt = require('jsonwebtoken');

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret === 'your_super_secret_jwt_key_here') {
    throw new Error('JWT_SECRET is not configured in environment variables.');
  }
  return secret;
};

/**
 * Create a signed JWT for the given user ID.
 */
const signToken = (userId) => {
  return jwt.sign({ id: userId }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

/**
 * Parse duration strings like "7d", "24h" into milliseconds for cookie maxAge.
 */
const getCookieMaxAge = () => {
  const raw = process.env.JWT_EXPIRES_IN || '7d';
  const match = String(raw).match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const value = Number(match[1]);
  const unit = match[2];
  const multipliers = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
  return value * multipliers[unit];
};

/**
 * Attach an httpOnly auth cookie and return the raw token for API clients.
 */
const sendAuthResponse = (res, statusCode, user) => {
  const token = signToken(user._id);

  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: getCookieMaxAge(),
  });

  return res.status(statusCode).json({
    success: true,
    token,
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
};

module.exports = {
  signToken,
  getJwtSecret,
  sendAuthResponse,
};
