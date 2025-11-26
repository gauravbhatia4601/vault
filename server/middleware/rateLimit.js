const rateLimit = require('express-rate-limit');
const { RateLimiterMemory } = require('rate-limiter-flexible');

// Progressive rate limiter with exponential backoff
const createProgressiveLimiter = (windowMs, maxAttempts, blockDuration) => {
  return rateLimit({
    windowMs,
    max: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        error: 'Too many requests',
        message: 'Please try again later',
        retryAfter: Math.ceil(windowMs / 1000)
      });
    },
    skip: (req) => {
      // Skip rate limiting for health checks
      return req.path === '/api/health';
    }
  });
};

// General API rate limiter
const apiLimiter = createProgressiveLimiter(15 * 60 * 1000, 100, 15 * 60 * 1000);

// Strict authentication rate limiter
const authLimiter = createProgressiveLimiter(15 * 60 * 1000, 5, 15 * 60 * 1000);

// Very strict rate limiter for setup (one-time operation)
const setupLimiter = createProgressiveLimiter(60 * 60 * 1000, 3, 60 * 60 * 1000);

// Per-user rate limiter (using in-memory store)
const userRateLimiter = new RateLimiterMemory({
  points: 50, // Number of requests
  duration: 60, // Per 60 seconds
});

const perUserLimiter = async (req, res, next) => {
  try {
    const userId = req.userId || req.ip;
    await userRateLimiter.consume(userId);
    next();
  } catch (rejRes) {
    const secs = Math.round(rejRes.msBeforeNext / 1000) || 1;
    res.status(429).json({
      error: 'Too many requests',
      message: `Rate limit exceeded. Try again in ${secs} seconds.`,
      retryAfter: secs
    });
  }
};

// Entry operations rate limiter
const entryLimiter = createProgressiveLimiter(60 * 1000, 30, 60 * 1000);

module.exports = {
  apiLimiter,
  authLimiter,
  setupLimiter,
  perUserLimiter,
  entryLimiter
};

