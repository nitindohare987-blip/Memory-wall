const { v2: cloudinary } = require('cloudinary');

const isCloudinaryConfigured = () => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  return Boolean(
    CLOUDINARY_CLOUD_NAME &&
      CLOUDINARY_API_KEY &&
      CLOUDINARY_API_SECRET &&
      !CLOUDINARY_CLOUD_NAME.startsWith('your_')
  );
};

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

/**
 * Upload a file buffer directly to Cloudinary.
 * @param {Buffer} buffer - Image file buffer from multer memory storage
 * @param {string} folder - Cloudinary folder path
 * @returns {Promise<{url: string, publicId: string, width: number, height: number}>}
 */
const uploadImageBuffer = (buffer, folder = 'memory-wall-2/memories') => {
  if (!isCloudinaryConfigured()) {
    const err = new Error(
      'Cloudinary is not configured yet. Please add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to backend/.env.'
    );
    err.statusCode = 503;
    throw err;
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [
          { width: 1600, crop: 'limit' },
          { quality: 'auto', fetch_format: 'auto' },
        ],
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
        });
      }
    );

    stream.end(buffer);
  });
};

/**
 * Delete an image from Cloudinary by its public_id.
 * Safely handles missing/unconfigured assets so database operations aren't blocked.
 * @param {string} publicId - Cloudinary public_id
 * @returns {Promise<{deleted: boolean, result: string}>}
 */
const deleteImage = async (publicId) => {
  if (!publicId || typeof publicId !== 'string') {
    return { deleted: false, result: 'skipped_empty_id' };
  }
  if (!isCloudinaryConfigured()) {
    console.warn(`[Cloudinary Warning] Skipping delete for "${publicId}": Cloudinary is not configured.`);
    return { deleted: false, result: 'not_configured' };
  }
  try {
    const response = await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    const result = response?.result || 'unknown';
    if (result !== 'ok' && result !== 'not found') {
      console.warn(`[Cloudinary Warning] Unexpected destroy result for "${publicId}": ${result}`);
    }
    return { deleted: result === 'ok', result };
  } catch (error) {
    console.warn(`[Cloudinary Warning] Failed to delete asset "${publicId}": ${error.message}`);
    return { deleted: false, result: 'error' };
  }
};

module.exports = {
  cloudinary,
  isCloudinaryConfigured,
  uploadImageBuffer,
  deleteImage,
};
