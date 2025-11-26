require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const connectDB = require('./config/database');
const { apiLimiter, authLimiter, setupLimiter, entryLimiter } = require('./middleware/rateLimit');
const { validateEnvironmentVariables, checkEnvFilePermissions } = require('./utils/secrets');

const app = express();

// Trust proxy for rate limiting
app.set('trust proxy', 1);

// Validate environment variables
try {
  validateEnvironmentVariables();
  checkEnvFilePermissions();
} catch (error) {
  console.error('❌ Environment validation failed:', error.message);
  process.exit(1);
}

// Connect to MongoDB
connectDB();

// HTTPS redirect middleware (production only)
if (process.env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    if (req.header('x-forwarded-proto') !== 'https') {
      res.redirect(`https://${req.header('host')}${req.url}`);
    } else {
      next();
    }
  });
}

// CSP middleware (must be before helmet)
const { cspMiddleware } = require('./middleware/csp');
app.use(cspMiddleware);

// Security middleware with full Helmet configuration
app.use(helmet({
  contentSecurityPolicy: false, // Handled by cspMiddleware
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  referrerPolicy: {
    policy: "strict-origin-when-cross-origin"
  },
  permissionsPolicy: {
    features: {
      geolocation: ["'none'"],
      microphone: ["'none'"],
      camera: ["'none'"],
      payment: ["'none'"]
    }
  },
  xContentTypeOptions: true,
  crossOriginEmbedderPolicy: true,
  crossOriginOpenerPolicy: true,
  xXssProtection: true
}));

app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? process.env.ALLOWED_ORIGINS?.split(',') || process.env.ORIGIN || ['https://vault.technioz.com']
    : 'http://localhost:4000',
  credentials: true, // Required for httpOnly cookies
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400 // 24 hours
}));

// Rate limiting
app.use('/api/', apiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/setup', setupLimiter);
app.use('/api/entries', entryLimiter);

// Cookie parser (must be before body parser)
app.use(cookieParser());

// Body parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve static files
app.use(express.static('public'));

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/webauthn', require('./routes/webauthn'));
app.use('/api/entries', require('./routes/entries'));
app.use('/api/backup', require('./routes/backup'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    mongodb: require('mongoose').connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  // Log error details server-side only
  if (process.env.NODE_ENV === 'development') {
    console.error('Error:', err);
  } else {
    // In production, log structured errors without sensitive data
    console.error('Error:', {
      message: err.message,
      stack: err.stack,
      path: req.path,
      method: req.method,
      timestamp: new Date().toISOString()
    });
  }

  // Sanitize error response
  const statusCode = err.statusCode || err.status || 500;
  const isDevelopment = process.env.NODE_ENV === 'development';
  
  // Generic error messages for production
  let errorMessage = 'An error occurred';
  if (statusCode === 401) {
    errorMessage = 'Authentication failed';
  } else if (statusCode === 403) {
    errorMessage = 'Access denied';
  } else if (statusCode === 404) {
    errorMessage = 'Resource not found';
  } else if (statusCode === 429) {
    errorMessage = 'Too many requests';
  } else if (statusCode >= 500) {
    errorMessage = 'Internal server error';
  }

  res.status(statusCode).json({
    error: errorMessage,
    ...(isDevelopment && { details: err.message })
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Remove server version information
app.disable('x-powered-by');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log('\n' + '='.repeat(60));
  console.log('🔐 Vault Server v2.0');
  console.log('='.repeat(60));
  console.log(`✓ Server running on port ${PORT}`);
  console.log(`✓ Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`✓ API: http://localhost:${PORT}/api`);
  console.log(`✓ Health: http://localhost:${PORT}/api/health`);
  console.log('='.repeat(60) + '\n');
});

module.exports = app;
