const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getAllWebsites,
  getWebsite,
  createWebsite,
  scrapeWebsite,
  getEmbedCode
} = require('../controllers/websiteController');

router.get('/', protect, getAllWebsites);
router.get('/:id', protect, getWebsite);
router.post('/', protect, createWebsite);
router.post('/:id/scrape', protect, scrapeWebsite);
router.get('/:id/embed', protect, getEmbedCode);

module.exports = router;