const express = require('express');
const router = express.Router();
const User = require('../models/User');
const jwt = require('jsonwebtoken');

// Check if master password is set
router.get('/status', async (req, res) => {
  try {
    const isConfigured = await User.isPasswordConfigured();
    res.json({ isConfigured });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Setup master password (ONE TIME ONLY)
router.post('/setup', async (req, res) => {
  try {
    const { password, salt, authTest } = req.body;

    // Check if password is already configured
    const isConfigured = await User.isPasswordConfigured();
    if (isConfigured) {
      return res.status(403).json({
        error: 'Master password already set. Cannot be changed.'
      });
    }

    // Validate input
    if (!password || !salt || !authTest) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Validate password strength (minimum 8 characters)
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    // Validate salt format (base64)
    const base64Regex = /^[A-Za-z0-9+/]+={0,2}$/;
    if (typeof salt !== 'string' || !base64Regex.test(salt)) {
      return res.status(400).json({ error: 'Invalid salt format' });
    }

    // Validate authTest structure
    if (!authTest || typeof authTest !== 'object' || !authTest.data || !authTest.iv) {
      return res.status(400).json({ error: 'Invalid authTest structure' });
    }

    // Validate authTest data format (base64)
    if (!base64Regex.test(authTest.data) || !base64Regex.test(authTest.iv)) {
      return res.status(400).json({ error: 'Invalid authTest format' });
    }

    // Create user with master password
    const user = new User({
      masterPasswordHash: password, // Will be hashed by pre-save hook
      salt,
      authTest,
      isPasswordSet: true
    });

    await user.save();

    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET || 'fallback_secret_change_in_production',
      { expiresIn: '15m' }
    );

    res.status(201).json({
      message: 'Master password set successfully',
      token,
      salt: user.salt
    });
  } catch (error) {
    console.error('Setup error:', error);
    res.status(500).json({ error: 'Failed to setup master password' });
  }
});

// Login with master password
router.post('/login', async (req, res) => {
  try {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: 'Password required' });
    }

    // Validate password is a string
    if (typeof password !== 'string') {
      return res.status(400).json({ error: 'Invalid password format' });
    }

    // Find user (there should only be one)
    const user = await User.findOne({ isPasswordSet: true }).select('+masterPasswordHash');

    if (!user) {
      return res.status(404).json({ error: 'Master password not set' });
    }

    // Verify password
    const isValid = await user.verifyPassword(password);

    if (!isValid) {
      // Add delay to prevent timing attacks
      await new Promise(resolve => setTimeout(resolve, 1000));
      return res.status(401).json({ error: 'Incorrect password' });
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET || 'fallback_secret_change_in_production',
      { expiresIn: '15m' }
    );

    res.json({
      message: 'Login successful',
      token,
      salt: user.salt,
      authTest: user.authTest
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Verify token (session check)
router.get('/verify', async (req, res) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
      return res.json({ valid: false });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    res.json({ valid: true, userId: decoded.userId });
  } catch (error) {
    res.json({ valid: false });
  }
});

module.exports = router;
