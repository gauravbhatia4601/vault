const express = require('express');
const router = express.Router();
const Entry = require('../models/Entry');
const auth = require('../middleware/auth');
const { validateEncryptedField, validateObjectId, handleValidationErrors, validateRequestSize, sanitizeQuery } = require('../utils/validation');
const { logEntryOperation } = require('../middleware/audit');

// Get all entries
router.get('/', 
  auth, 
  validateRequestSize(),
  logEntryOperation('ENTRY_READ'),
  async (req, res) => {
  try {
    // Sanitize query parameters to prevent NoSQL injection
    const sanitizedQuery = sanitizeQuery({ userId: req.userId });
    const entries = await Entry.find(sanitizedQuery).sort({ createdAt: -1 }).limit(1000); // Limit results
    res.json(entries);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch entries' });
  }
});

// Get single entry
router.get('/:id', 
  auth, 
  validateObjectId('id'),
  handleValidationErrors,
  logEntryOperation('ENTRY_READ'),
  async (req, res) => {
  try {
    const entry = await Entry.findOne({
      _id: req.params.id,
      userId: req.userId
    });

    if (!entry) {
      return res.status(404).json({ error: 'Entry not found' });
    }

    res.json(entry);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch entry' });
  }
});

// Create entry
router.post('/', 
  auth,
  validateRequestSize(5 * 1024 * 1024), // 5MB limit
  validateEncryptedField('title'),
  validateEncryptedField('username'),
  validateEncryptedField('password'),
  validateEncryptedField('link'),
  handleValidationErrors,
  logEntryOperation('ENTRY_CREATE'),
  async (req, res) => {
  try {
    const { title, username, password, link } = req.body;

    const entry = new Entry({
      userId: req.userId,
      title,
      username,
      password,
      link
    });

    await entry.save();
    res.status(201).json(entry);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create entry' });
  }
});

// Update entry
router.put('/:id', 
  auth,
  validateObjectId('id'),
  validateRequestSize(5 * 1024 * 1024), // 5MB limit
  validateEncryptedField('title'),
  validateEncryptedField('username'),
  validateEncryptedField('password'),
  validateEncryptedField('link'),
  handleValidationErrors,
  logEntryOperation('ENTRY_UPDATE'),
  async (req, res) => {
  try {
    const { title, username, password, link } = req.body;

    const entry = await Entry.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { title, username, password, link, updatedAt: Date.now() },
      { new: true, runValidators: true }
    );

    if (!entry) {
      return res.status(404).json({ error: 'Entry not found' });
    }

    res.json(entry);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update entry' });
  }
});

// Delete entry
router.delete('/:id', 
  auth,
  validateObjectId('id'),
  handleValidationErrors,
  logEntryOperation('ENTRY_DELETE'),
  async (req, res) => {
  try {

    const entry = await Entry.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId
    });

    if (!entry) {
      return res.status(404).json({ error: 'Entry not found' });
    }

    res.json({ message: 'Entry deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete entry' });
  }
});

module.exports = router;
