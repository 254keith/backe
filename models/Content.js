const mongoose = require('mongoose');

const contentSchema = new mongoose.Schema({
  website: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Website',
    required: true,
    index: true
  },
  pagePath: {
    type: String,
    required: true,
    index: true
  },
  elementId: {
    type: String,
    required: true,
    index: true
  },
  elementType: {
    type: String,
    enum: ['text', 'heading', 'paragraph', 'button', 'link', 'image', 'video', 'html'],
    required: true
  },
  selector: {
    type: String, // CSS selector for targeting
    required: true
  },
  originalContent: {
    type: String,
    required: true
  },
  currentContent: {
    type: String,
    required: true
  },
  metadata: {
    tagName: String,
    classes: [String],
    attributes: mongoose.Schema.Types.Mixed,
    dimensions: {
      width: Number,
      height: Number
    }
  },
  status: {
    type: String,
    enum: ['draft', 'published', 'archived'],
    default: 'draft'
  },
  version: {
    type: Number,
    default: 1
  },
  history: [{
    content: String,
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    updatedAt: {
      type: Date,
      default: Date.now
    },
    version: Number
  }],
  editedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  editedAt: {
    type: Date,
    default: Date.now
  },
  publishedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

// Compound index for unique content per element
contentSchema.index({ website: 1, pagePath: 1, elementId: 1 }, { unique: true });

module.exports = mongoose.model('Content', contentSchema);