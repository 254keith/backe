const Media = require('../models/Media');
const { uploadToCloudinary, deleteFromCloudinary } = require('../utils/cloudinary');

exports.uploadMedia = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const { websiteId } = req.body;
    const isImage = req.file.mimetype.startsWith('image/');
    const isVideo = req.file.mimetype.startsWith('video/');

    // Upload to Cloudinary
    const result = await uploadToCloudinary(req.file.buffer, {
      resource_type: isVideo ? 'video' : 'image',
      folder: `cms/${websiteId}`,
      transformation: isImage ? [{ quality: 'auto', fetch_format: 'auto' }] : undefined
    });

    // Create media record
    const media = await Media.create({
      website: websiteId,
      filename: result.original_filename || req.file.originalname,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      url: result.secure_url,
      thumbnailUrl: isImage ? result.secure_url.replace('/upload/', '/upload/w_300,h_200,c_fill/') : null,
      publicId: result.public_id,
      type: isImage ? 'image' : isVideo ? 'video' : 'document',
      dimensions: isImage ? { width: result.width, height: result.height } : undefined,
      duration: result.duration,
      uploadedBy: req.user.id
    });

    res.status(201).json({
      success: true,
      data: media
    });
  } catch (error) {
    res.status(500).json({ message: 'Upload failed', error: error.message });
  }
};

exports.getMediaByWebsite = async (req, res) => {
  try {
    const { websiteId } = req.params;
    const { type, search } = req.query;

    let query = { website: websiteId };
    if (type) query.type = type;
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { originalName: { $regex: search, $options: 'i' } }
      ];
    }

    const media = await Media.find(query)
      .populate('uploadedBy', 'name')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: media.length,
      data: media
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateMedia = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, alt } = req.body;

    const media = await Media.findByIdAndUpdate(
      id,
      { title, alt },
      { new: true }
    );

    if (!media) {
      return res.status(404).json({ message: 'Media not found' });
    }

    res.json({
      success: true,
      data: media
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.deleteMedia = async (req, res) => {
  try {
    const { id } = req.params;
    const media = await Media.findById(id);

    if (!media) {
      return res.status(404).json({ message: 'Media not found' });
    }

    // Delete from Cloudinary
    await deleteFromCloudinary(media.publicId, media.type === 'video' ? 'video' : 'image');

    // Delete from database
    await media.deleteOne();

    res.json({
      success: true,
      message: 'Media deleted successfully'
    });
  } catch (error) {
    res.status(500).json({ message: 'Delete failed', error: error.message });
  }
};

exports.getMediaStats = async (req, res) => {
  try {
    const { websiteId } = req.params;
    
    const stats = await Media.aggregate([
      { $match: { website: new require('mongoose').Types.ObjectId(websiteId) } },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
          totalSize: { $sum: '$size' }
        }
      }
    ]);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};