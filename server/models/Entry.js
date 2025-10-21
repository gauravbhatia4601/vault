const mongoose = require('mongoose');

const entrySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  // Encrypted data
  title: {
    encrypted: { type: String, required: true },
    iv: { type: String, required: true }
  },
  username: {
    encrypted: { type: String, required: true },
    iv: { type: String, required: true }
  },
  password: {
    encrypted: { type: String, required: true },
    iv: { type: String, required: true }
  },
  link: {
    encrypted: { type: String, required: true },
    iv: { type: String, required: true }
  },
  // Metadata
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for faster queries
entrySchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Entry', entrySchema);
