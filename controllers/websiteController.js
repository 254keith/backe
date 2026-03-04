const axios = require('axios');
const cheerio = require('cheerio');
const { v4: uuidv4 } = require('uuid');
const Website = require('../models/Website');
const Content = require('../models/Content');

exports.getAllWebsites = async (req, res) => {
  try {
    const websites = await Website.find().sort({ createdAt: -1 });
    res.json({ success: true, count: websites.length, data: websites });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getWebsite = async (req, res) => {
  try {
    const website = await Website.findById(req.params.id);
    if (!website) {
      return res.status(404).json({ message: 'Website not found' });
    }
    res.json({ success: true, data: website });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.createWebsite = async (req, res) => {
  try {
    const { name, url, description } = req.body;
    
    // Generate API key for embedding
    const apiKey = uuidv4();

    const website = await Website.create({
      name,
      url,
      description,
      apiKey,
      status: 'active'
    });

    res.status(201).json({
      success: true,
      data: website,
      embedCode: `<script src="${process.env.BACKEND_URL || 'http://localhost:5000'}/embed/cms.js" data-api-key="${apiKey}" async></script>`
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.scrapeWebsite = async (req, res) => {
  try {
    const { id } = req.params;
    const website = await Website.findById(id);
    
    if (!website) {
      return res.status(404).json({ message: 'Website not found' });
    }

    // Update sync status
    website.syncStatus = 'syncing';
    await website.save();

    try {
      // Fetch the website
      const response = await axios.get(website.url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; CMS-Bot/1.0)'
        },
        timeout: 30000
      });

      const $ = cheerio.load(response.data);
      const pagePath = '/';
      const contents = [];

      // Detect text elements
      $('h1, h2, h3, h4, h5, h6, p, span, a, button, label').each((index, element) => {
        const $el = $(element);
        const text = $el.text().trim();
        
        if (text && text.length > 0) {
          const elementId = `cms-${uuidv4().slice(0, 8)}`;
          const selector = generateSelector($, element);
          
          let type = 'text';
          if (element.tagName.match(/^h[1-6]$/i)) type = 'heading';
          else if (element.tagName === 'p') type = 'paragraph';
          else if (element.tagName === 'button') type = 'button';
          else if (element.tagName === 'a') type = 'link';

          contents.push({
            website: website._id,
            pagePath,
            elementId,
            elementType: type,
            selector,
            originalContent: text,
            currentContent: text,
            metadata: {
              tagName: element.tagName,
              classes: $el.attr('class') ? $el.attr('class').split(' ') : [],
              attributes: getAttributes($el)
            }
          });
        }
      });

      // Detect images
      $('img').each((index, element) => {
        const $el = $(element);
        const src = $el.attr('src');
        
        if (src) {
          const elementId = `cms-img-${uuidv4().slice(0, 8)}`;
          const selector = generateSelector($, element);
          
          contents.push({
            website: website._id,
            pagePath,
            elementId,
            elementType: 'image',
            selector,
            originalContent: src,
            currentContent: src,
            metadata: {
              tagName: 'img',
              classes: $el.attr('class') ? $el.attr('class').split(' ') : [],
              attributes: getAttributes($el),
              alt: $el.attr('alt') || ''
            }
          });
        }
      });

      // Detect videos
      $('video, iframe[src*="youtube"], iframe[src*="vimeo"]').each((index, element) => {
        const $el = $(element);
        const elementId = `cms-vid-${uuidv4().slice(0, 8)}`;
        const selector = generateSelector($, element);
        
        let src = $el.attr('src');
        if (!src && element.tagName === 'video') {
          src = $el.find('source').first().attr('src');
        }

        if (src) {
          contents.push({
            website: website._id,
            pagePath,
            elementId,
            elementType: 'video',
            selector,
            originalContent: src,
            currentContent: src,
            metadata: {
              tagName: element.tagName,
              classes: $el.attr('class') ? $el.attr('class').split(' ') : [],
              attributes: getAttributes($el)
            }
          });
        }
      });

      // Bulk upsert content
      for (const content of contents) {
        await Content.findOneAndUpdate(
          { 
            website: content.website, 
            pagePath: content.pagePath, 
            elementId: content.elementId 
          },
          content,
          { upsert: true, new: true }
        );
      }

      // Update website
      website.lastSynced = new Date();
      website.syncStatus = 'idle';
      website.pages = [{ path: pagePath, title: $('title').text(), lastScraped: new Date(), contentCount: contents.length }];
      await website.save();

      res.json({
        success: true,
        message: `Scraped ${contents.length} elements`,
        data: {
          totalElements: contents.length,
          textElements: contents.filter(c => ['text', 'heading', 'paragraph'].includes(c.elementType)).length,
          images: contents.filter(c => c.elementType === 'image').length,
          videos: contents.filter(c => c.elementType === 'video').length
        }
      });

    } catch (scrapeError) {
      website.syncStatus = 'error';
      await website.save();
      throw scrapeError;
    }

  } catch (error) {
    res.status(500).json({ message: 'Scraping failed', error: error.message });
  }
};

exports.getEmbedCode = async (req, res) => {
  try {
    const website = await Website.findById(req.params.id);
    if (!website) {
      return res.status(404).json({ message: 'Website not found' });
    }

    const backendUrl = process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 5000}`;
    
    res.json({
      success: true,
      embedCode: `<script src="${backendUrl}/embed/cms-embed.js" data-api-key="${website.apiKey}" data-auto-init="true" async></script>`,
      instructions: 'Add this script tag to the <head> or before closing </body> tag of your website'
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Helper functions
function generateSelector($, element) {
  const $el = $(element);
  let selector = element.tagName.toLowerCase();
  
  if ($el.attr('id')) {
    selector += `#${$el.attr('id')}`;
  } else if ($el.attr('class')) {
    const classes = $el.attr('class').split(' ').join('.');
    selector += `.${classes}`;
  }
  
  // Add nth-child for specificity if needed
  const siblings = $el.parent().children(selector.split('.')[0]);
  if (siblings.length > 1) {
    const index = $el.index() + 1;
    selector += `:nth-child(${index})`;
  }
  
  return selector;
}

function getAttributes($el) {
  const attributes = {};
  const domEl = $el[0];
  if (domEl && domEl.attribs) {
    Object.keys(domEl.attribs).forEach(key => {
      if (!['class', 'id'].includes(key)) {
        attributes[key] = domEl.attribs[key];
      }
    });
  }
  return attributes;
}