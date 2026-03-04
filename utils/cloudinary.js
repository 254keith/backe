const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

exports.uploadToCloudinary = (fileBuffer, options = {}) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: options.resource_type || 'auto',
        folder: options.folder || 'cms-uploads',
        transformation: options.transformation || [],
        ...options
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    
    const streamifier = require('streamifier');
    streamifier.createReadStream(fileBuffer).pipe(uploadStream);
  });
};

exports.deleteFromCloudinary = async (publicId, resourceType = 'image') => {
  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType
    });
    return result;
  } catch (error) {
    throw error;
  }
};

exports.generateThumbnail = (publicId, options = {}) => {
  return cloudinary.url(publicId, {
    width: options.width || 300,
    height: options.height || 200,
    crop: 'fill',
    quality: 'auto'
  });
};

module.exports = cloudinary;