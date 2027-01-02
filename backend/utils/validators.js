const { body, param } = require('express-validator');

const CATEGORIES = [
  'Travel',
  'Everyday',
  'Friends',
  'Family',
  'Celebration',
  'Nature',
  'Food',
  'Work & Study',
  'Creative',
  'Other',
];

const registerRules = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Full name is required')
    .isLength({ min: 2, max: 60 })
    .withMessage('Name must be between 2 and 60 characters'),
  body('username')
    .trim()
    .notEmpty()
    .withMessage('Username is required')
    .isLength({ min: 3, max: 24 })
    .withMessage('Username must be between 3 and 24 characters')
    .matches(/^[a-zA-Z0-9_.-]+$/)
    .withMessage('Username can only contain letters, numbers, underscores, dots, and hyphens'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 6, max: 128 })
    .withMessage('Password must be at least 6 characters long'),
];

const loginRules = [
  body('identifier')
    .trim()
    .optional({ checkFalsy: true }),
  body('email')
    .trim()
    .optional({ checkFalsy: true }),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  body().custom((_, { req }) => {
    if (!req.body.identifier && !req.body.email) {
      throw new Error('Email or username is required');
    }
    return true;
  }),
];

const profileUpdateRules = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 60 })
    .withMessage('Name must be between 2 and 60 characters'),
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 220 })
    .withMessage('Bio must be 220 characters or fewer'),
];

const createMemoryRules = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Memory title is required')
    .isLength({ min: 2, max: 90 })
    .withMessage('Title must be between 2 and 90 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 1200 })
    .withMessage('Description must be 1200 characters or fewer'),
  body('location')
    .optional()
    .trim()
    .isLength({ max: 60 })
    .withMessage('Location must be 60 characters or fewer'),
  body('category')
    .optional()
    .isIn(CATEGORIES)
    .withMessage('Invalid memory category'),
  body('mood')
    .optional()
    .trim()
    .isLength({ max: 10 })
    .withMessage('Invalid mood value'),
  body('memoryDate')
    .optional({ checkFalsy: true })
    .isISO8601()
    .withMessage('Memory date must be a valid date'),
  body('album')
    .optional({ checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid album ID'),
  body('isPublic')
    .optional()
    .isIn(['true', 'false', true, false])
    .withMessage('isPublic must be true or false'),
  body('coverIndex')
    .optional({ checkFalsy: true })
    .isInt({ min: 0, max: 9 })
    .withMessage('Cover photo index must be between 0 and 9'),
];

const updateMemoryRules = [
  param('id').isMongoId().withMessage('Invalid memory ID'),
  body('title')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Title cannot be empty')
    .isLength({ min: 2, max: 90 })
    .withMessage('Title must be between 2 and 90 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 1200 })
    .withMessage('Description must be 1200 characters or fewer'),
  body('location')
    .optional()
    .trim()
    .isLength({ max: 60 })
    .withMessage('Location must be 60 characters or fewer'),
  body('category')
    .optional()
    .isIn(CATEGORIES)
    .withMessage('Invalid memory category'),
  body('mood')
    .optional()
    .trim()
    .isLength({ max: 10 })
    .withMessage('Invalid mood value'),
  body('memoryDate')
    .optional({ checkFalsy: true })
    .isISO8601()
    .withMessage('Memory date must be a valid date'),
  body('album')
    .optional({ checkFalsy: true })
    .custom((val) => val === '' || val === null || /^[a-f\d]{24}$/i.test(val))
    .withMessage('Invalid album ID'),
  body('isPublic')
    .optional()
    .isIn(['true', 'false', true, false])
    .withMessage('isPublic must be true or false'),
  body('coverIndex')
    .optional({ checkFalsy: true })
    .isInt({ min: 0, max: 9 })
    .withMessage('Cover photo index must be between 0 and 9'),
  body('coverPublicId')
    .optional({ checkFalsy: true })
    .isString()
    .trim()
    .isLength({ max: 240 })
    .withMessage('Invalid cover image reference'),
  body('removeImagePublicIds')
    .optional({ checkFalsy: true })
    .custom((val) => {
      if (Array.isArray(val)) return val.every((item) => typeof item === 'string');
      if (typeof val === 'string') {
        try {
          const parsed = JSON.parse(val);
          return Array.isArray(parsed) && parsed.every((item) => typeof item === 'string');
        } catch (_) {
          return false;
        }
      }
      return false;
    })
    .withMessage('Invalid removeImagePublicIds payload'),
];

const createAlbumRules = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Album title is required')
    .isLength({ min: 2, max: 60 })
    .withMessage('Album title must be between 2 and 60 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage('Album description must be 300 characters or fewer'),
  body('category')
    .optional()
    .isIn(CATEGORIES)
    .withMessage('Invalid album category'),
];

const updateAlbumRules = [
  param('id').isMongoId().withMessage('Invalid album ID'),
  body('title')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Album title cannot be empty')
    .isLength({ min: 2, max: 60 })
    .withMessage('Album title must be between 2 and 60 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage('Album description must be 300 characters or fewer'),
  body('category')
    .optional()
    .isIn(CATEGORIES)
    .withMessage('Invalid album category'),
];

const commentRules = [
  param('memoryId').isMongoId().withMessage('Invalid memory ID'),
  body('text')
    .trim()
    .notEmpty()
    .withMessage('Comment text cannot be empty')
    .isLength({ min: 1, max: 500 })
    .withMessage('Comment must be 500 characters or fewer'),
];

const mongoIdParam = (name = 'id') => [
  param(name).isMongoId().withMessage(`Invalid ${name}`),
];

module.exports = {
  CATEGORIES,
  registerRules,
  loginRules,
  profileUpdateRules,
  createMemoryRules,
  updateMemoryRules,
  createAlbumRules,
  updateAlbumRules,
  commentRules,
  mongoIdParam,
};
