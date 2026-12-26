const mongoose = require('mongoose');
const { CATEGORIES } = require('../utils/validators');

const albumSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Album title is required'],
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    category: {
      type: String,
      enum: CATEGORIES,
      default: 'Everyday',
    },
    coverImage: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

albumSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Album', albumSchema);
