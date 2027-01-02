const mongoose = require('mongoose');
const { CATEGORIES } = require('../utils/validators');

const memoryImageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
    },
    publicId: {
      type: String,
      required: true,
    },
    width: {
      type: Number,
      default: 0,
    },
    height: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

const memorySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Memory title is required'],
      trim: true,
      minlength: 2,
      maxlength: 90,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1200,
      default: '',
    },
    // Multi-photo support (ordered array of uploaded Cloudinary images)
    images: {
      type: [memoryImageSchema],
      default: [],
    },
    coverImageIndex: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Kept in sync with the selected cover photo for backward compatibility
    // with existing single-photo memories, albums, and dashboard queries.
    imageUrl: {
      type: String,
      required: [true, 'Image URL is required'],
    },
    imagePublicId: {
      type: String,
      required: true,
    },
    imageWidth: {
      type: Number,
      default: 0,
    },
    imageHeight: {
      type: Number,
      default: 0,
    },
    location: {
      type: String,
      trim: true,
      maxlength: 60,
      default: '',
    },
    memoryDate: {
      type: Date,
      default: Date.now,
    },
    category: {
      type: String,
      enum: CATEGORIES,
      default: 'Everyday',
      index: true,
    },
    mood: {
      type: String,
      trim: true,
      maxlength: 10,
      default: '📸',
    },
    album: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Album',
      default: null,
      index: true,
    },
    isPublic: {
      type: Boolean,
      default: true,
      index: true,
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true,
  }
);

memorySchema.index({ isPublic: 1, createdAt: -1 });
memorySchema.index({ title: 'text', description: 'text', location: 'text' });

module.exports = mongoose.model('Memory', memorySchema);
