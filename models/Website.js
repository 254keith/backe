const mongoose = require('mongoose');

const websiteSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  url: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'pending'],
    default: 'pending'
  },
  lastSynced: {
    type: Date,
    default: null
  },
  syncStatus: {
    type: String,
    enum: ['idle', 'syncing', 'error'],
    default: 'idle'
  },
  pages: [{
    path: String,
    title: String,
    lastScraped: Date,
    contentCount: Number
  }],
  settings: {
    autoSync: { type: Boolean, default: false },
    syncInterval: { type: Number, default: 60 }, // minutes
    allowedDomains: [String]
  },
  apiKey: {
    type: String,
    unique: true,
    sparse: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Website', websiteSchema);