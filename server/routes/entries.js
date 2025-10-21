const express = require('express');
const router = express.Router();
const Entry = require('../models/Entry');
const auth = require('../middleware/auth');

// Get all entries
router.get('/', auth, async (req, res) => {
  try {
    const entries = await Entry.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json(entries);
  } catch (error) {
    console.error('Get entries error:', error);
    res.status(500).json({ error: 'Failed to fetch entries' });
  }
});

// Get single entry
router.get('/:id', auth, async (req, res) => {
  try {
    // Validate MongoDB ObjectId format
    if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ error: 'Invalid entry ID format' });
    }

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
router.post('/', auth, async (req, res) => {
  try {
    const { title, username, password, link } = req.body;

    // Validate required encrypted fields
    if (!title || !title.encrypted || !title.iv) {
      return res.status(400).json({ error: 'Missing or invalid title field' });
    }
    if (!username || !username.encrypted || !username.iv) {
      return res.status(400).json({ error: 'Missing or invalid username field' });
    }
    if (!password || !password.encrypted || !password.iv) {
      return res.status(400).json({ error: 'Missing or invalid password field' });
    }
    if (!link || !link.encrypted || !link.iv) {
      return res.status(400).json({ error: 'Missing or invalid link field' });
    }

    // Validate encrypted data format (base64)
    const base64Regex = /^[A-Za-z0-9+/]+={0,2}$/;
    if (!base64Regex.test(title.encrypted) || !base64Regex.test(username.encrypted) || 
        !base64Regex.test(password.encrypted) || !base64Regex.test(link.encrypted)) {
      return res.status(400).json({ error: 'Invalid encrypted data format' });
    }

    // Validate IV format and length
    if (!base64Regex.test(title.iv) || !base64Regex.test(username.iv) || 
        !base64Regex.test(password.iv) || !base64Regex.test(link.iv)) {
      return res.status(400).json({ error: 'Invalid IV format' });
    }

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
    console.error('Create entry error:', error);
    res.status(500).json({ error: 'Failed to create entry' });
  }
});

// Update entry
router.put('/:id', auth, async (req, res) => {
  try {
    const { title, username, password, link } = req.body;

    // Validate MongoDB ObjectId format
    if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ error: 'Invalid entry ID format' });
    }

    // Validate required encrypted fields
    if (!title || !title.encrypted || !title.iv) {
      return res.status(400).json({ error: 'Missing or invalid title field' });
    }
    if (!username || !username.encrypted || !username.iv) {
      return res.status(400).json({ error: 'Missing or invalid username field' });
    }
    if (!password || !password.encrypted || !password.iv) {
      return res.status(400).json({ error: 'Missing or invalid password field' });
    }
    if (!link || !link.encrypted || !link.iv) {
      return res.status(400).json({ error: 'Missing or invalid link field' });
    }

    // Validate encrypted data format (base64)
    const base64Regex = /^[A-Za-z0-9+/]+={0,2}$/;
    if (!base64Regex.test(title.encrypted) || !base64Regex.test(username.encrypted) || 
        !base64Regex.test(password.encrypted) || !base64Regex.test(link.encrypted)) {
      return res.status(400).json({ error: 'Invalid encrypted data format' });
    }

    // Validate IV format
    if (!base64Regex.test(title.iv) || !base64Regex.test(username.iv) || 
        !base64Regex.test(password.iv) || !base64Regex.test(link.iv)) {
      return res.status(400).json({ error: 'Invalid IV format' });
    }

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
    console.error('Update entry error:', error);
    res.status(500).json({ error: 'Failed to update entry' });
  }
});

// Delete entry
router.delete('/:id', auth, async (req, res) => {
  try {
    // Validate MongoDB ObjectId format
    if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ error: 'Invalid entry ID format' });
    }

    const entry = await Entry.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId
    });

    if (!entry) {
      return res.status(404).json({ error: 'Entry not found' });
    }

    res.json({ message: 'Entry deleted successfully' });
  } catch (error) {
    console.error('Delete entry error:', error);
    res.status(500).json({ error: 'Failed to delete entry' });
  }
});

module.exports = router;
