const Content = require('../models/Content');
const Website = require('../models/Website');

exports.getContentByWebsite = async (req, res) => {
  try {
    const { websiteId } = req.params;
    const { page, status, type, search } = req.query;

    let query = { website: websiteId };
    
    if (page) query.pagePath = page;
    if (status) query.status = status;
    if (type) query.elementType = type;
    if (search) {
      query.$or = [
        { currentContent: { $regex: search, $options: 'i' } },
        { elementId: { $regex: search, $options: 'i' } }
      ];
    }

    const contents = await Content.find(query)
      .populate('editedBy', 'name email')
      .sort({ updatedAt: -1 });

    res.json({
      success: true,
      count: contents.length,
      data: contents
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getContentByPage = async (req, res) => {
  try {
    const { websiteId, pagePath } = req.params;
    
    const contents = await Content.find({ 
      website: websiteId,
      pagePath: decodeURIComponent(pagePath),
      status: { $ne: 'archived' }
    }).populate('editedBy', 'name');

    res.json({
      success: true,
      count: contents.length,
      data: contents
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateContent = async (req, res) => {
  try {
    const { id } = req.params;
    const { currentContent, status } = req.body;

    const content = await Content.findById(id);
    if (!content) {
      return res.status(404).json({ message: 'Content not found' });
    }

    // Save to history before updating
    content.history.push({
      content: content.currentContent,
      updatedBy: req.user.id,
      updatedAt: new Date(),
      version: content.version
    });

    // Keep only last 10 versions
    if (content.history.length > 10) {
      content.history = content.history.slice(-10);
    }

    // Update content
    if (currentContent !== undefined) {
      content.currentContent = currentContent;
    }
    
    if (status) {
      content.status = status;
      if (status === 'published') {
        content.publishedAt = new Date();
      }
    }

    content.version += 1;
    content.editedBy = req.user.id;
    content.editedAt = new Date();

    await content.save();

    res.json({
      success: true,
      data: content
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.bulkUpdate = async (req, res) => {
  try {
    const { updates } = req.body; // Array of { id, currentContent, status }
    
    const results = await Promise.all(
      updates.map(async (update) => {
        const content = await Content.findById(update.id);
        if (!content) return { id: update.id, error: 'Not found' };

        content.history.push({
          content: content.currentContent,
          updatedBy: req.user.id,
          updatedAt: new Date(),
          version: content.version
        });

        if (update.currentContent) content.currentContent = update.currentContent;
        if (update.status) {
          content.status = update.status;
          if (update.status === 'published') content.publishedAt = new Date();
        }

        content.version += 1;
        content.editedBy = req.user.id;
        content.editedAt = new Date();

        await content.save();
        return { id: update.id, success: true };
      })
    );

    res.json({
      success: true,
      data: results
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getContentHistory = async (req, res) => {
  try {
    const { id } = req.params;
    const content = await Content.findById(id)
      .populate('history.updatedBy', 'name email')
      .select('history');

    if (!content) {
      return res.status(404).json({ message: 'Content not found' });
    }

    res.json({
      success: true,
      data: content.history.reverse()
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.revertToVersion = async (req, res) => {
  try {
    const { id } = req.params;
    const { versionIndex } = req.body;

    const content = await Content.findById(id);
    if (!content) {
      return res.status(404).json({ message: 'Content not found' });
    }

    if (versionIndex < 0 || versionIndex >= content.history.length) {
      return res.status(400).json({ message: 'Invalid version index' });
    }

    const version = content.history[versionIndex];
    
    // Save current to history
    content.history.push({
      content: content.currentContent,
      updatedBy: req.user.id,
      updatedAt: new Date(),
      version: content.version
    });

    // Revert
    content.currentContent = version.content;
    content.version += 1;
    content.editedBy = req.user.id;
    content.editedAt = new Date();

    await content.save();

    res.json({
      success: true,
      data: content
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Public API for embedded script
exports.getPublishedContent = async (req, res) => {
  try {
    const { apiKey } = req.params;
    const { page } = req.query;

    const website = await Website.findOne({ apiKey });
    if (!website) {
      return res.status(404).json({ message: 'Website not found' });
    }

    const query = { 
      website: website._id,
      status: 'published'
    };
    
    if (page) query.pagePath = page;

    const contents = await Content.find(query).select('elementId currentContent elementType selector');

    // Transform to object for easy lookup
    const contentMap = {};
    contents.forEach(content => {
      contentMap[content.elementId] = {
        content: content.currentContent,
        type: content.elementType,
        selector: content.selector
      };
    });

    res.json({
      success: true,
      website: website.name,
      data: contentMap
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};