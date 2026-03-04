const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getContentByWebsite,
  updateContent,
  getPublishedContent
} = require('../controllers/contentController');

router.get('/website/:websiteId', protect, getContentByWebsite);
router.put('/:id', protect, updateContent);
router.get('/public/:apiKey', getPublishedContent);

module.exports = router;