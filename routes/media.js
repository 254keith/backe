const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const {
  uploadMedia,
  getMediaByWebsite,
  deleteMedia
} = require('../controllers/mediaController');

router.post('/upload', protect, upload.single('file'), uploadMedia);
router.get('/website/:websiteId', protect, getMediaByWebsite);
router.delete('/:id', protect, deleteMedia);

module.exports = router;