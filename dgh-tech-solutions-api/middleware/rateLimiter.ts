import rateLimit from 'express-rate-limit';

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again after 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'development' ? 1000 : 10,
  message: {
    success: false,
    message: 'Too many messages submitted. Please try again after an hour.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test',
});

// General flood protection for all /api routes. A single page view makes ~10–15
// API calls, and visitors behind shared IPs (offices, campuses) count together,
// so this must allow normal browsing. Sensitive endpoints have stricter limiters.
// API_RATE_LIMIT_MAX raises it only for load tests against a staging copy (all of a
// load test's requests come from one IP); config/env.ts warns while it is raised.
const API_RATE_LIMIT_MAX = Number(process.env.API_RATE_LIMIT_MAX) || 1000;

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: API_RATE_LIMIT_MAX,
  // Stripe webhooks are signature-verified and may arrive in bursts from Stripe's IPs;
  // health checks come from Docker every 30s. Neither should consume the visitor quota.
  skip: (req) => req.originalUrl.startsWith('/api/payments/webhook') || req.originalUrl === '/api/health',
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'development' ? 1000 : 20,
  message: {
    success: false,
    message: 'Too many accounts created from this IP, please try again after an hour.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'development',
});

export const qrScanLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: {
    success: false,
    message: 'Too many scan requests. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/** Browser error reports: a page stuck in an error loop can't flood the log. */
export const clientErrorLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => { res.status(204).end(); },
});
