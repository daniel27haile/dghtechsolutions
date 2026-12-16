import 'dotenv/config';
import { validateEnv } from './config/env';
validateEnv();
import express, { Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import mongoose from 'mongoose';
import connectDB from './config/db';
import errorHandler from './middleware/errorHandler';
import { sanitizeBody } from './middleware/sanitize';
import { requestLog } from './middleware/requestLog';
import { apiLimiter, qrScanLimiter, clientErrorLimiter } from './middleware/rateLimiter';
import { publicCache, clearsPublicCache } from './middleware/publicCache';
import { redirect } from './controllers/qrCodeController';

// Import routes
import authRoutes        from './routes/auth';
import serviceRoutes     from './routes/services';
import siteContentRoutes from './routes/siteContent';
import contactRoutes     from './routes/contact';
import analyticsRoutes   from './routes/analytics';
import settingsRoutes    from './routes/settings';
import resourceRoutes    from './routes/resources';
import userAuthRoutes    from './routes/userAuth';
import paymentRoutes     from './routes/payments';
import uploadRoutes      from './routes/upload';
import reviewRoutes      from './routes/reviews';
import progressRoutes    from './routes/progress';
import cartRoutes        from './routes/cart';
import couponRoutes      from './routes/coupons';
import payoutRoutes      from './routes/payouts';
import publisherRoutes   from './routes/publishers';
import affiliateRoutes   from './routes/affiliates';
import qrCodeRoutes      from './routes/qrCodes';
import userTaskRoutes         from './routes/userTasks';
import jobApplicationRoutes   from './routes/jobApplications';
import workspaceInsightsRoutes from './routes/workspaceInsights';
import studyTrackRoutes       from './routes/studyTracks';
import courseRoutes           from './routes/courses';
import shareRoutes from './routes/share';
import { sitemap } from './controllers/sitemapController';
import { reportClientError } from './controllers/clientErrorController';
import exerciseRoutes         from './routes/exercises';
import playgroundRoutes       from './routes/playgrounds';
import announcementRoutes     from './routes/announcements';
import { resumeInterruptedAnnouncements } from './services/announcements';

const app = express();

// Query values are plain strings/arrays — never nested objects that could become Mongo operators.
app.set('query parser', 'simple');
app.disable('x-powered-by');

// Connect to MongoDB
connectDB();
// A send interrupted by a restart or deploy carries on from where it stopped.
mongoose.connection.once('open', () => { resumeInterruptedAnnouncements().catch(err => console.error('[announcements] resume failed:', err)); });

// Trust proxy — production runs behind reverse proxies, and the client IP (used for rate
// limiting) comes from X-Forwarded-For. TRUST_PROXY = number of proxies in front of the API:
// 3 for the Docker stack (Cloudflare → Caddy → nginx → API; Caddy only accepts the header from
// Cloudflare, so 3 is safe without Cloudflare too), 1 if nginx terminates TLS itself.
if (process.env.NODE_ENV === 'production') {
  const hops = Number(process.env.TRUST_PROXY ?? 1);
  app.set('trust proxy', Number.isInteger(hops) && hops >= 0 ? hops : 1);
}

// Request ID on every response; 5xx and slow requests logged as JSON (middleware/requestLog.ts).
app.use(requestLog);

// CORS
const allowedOrigins = [
  process.env.FRONTEND_URL || 'http://localhost:4200',
  'https://dghtechsolutions.com',
  'https://www.dghtechsolutions.com',
];

const corsOptions = process.env.NODE_ENV === 'production'
  ? {
      origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
        if (!origin || allowedOrigins.includes(origin)) callback(null, true);
        else callback(new Error(`CORS policy does not allow origin: ${origin}`));
      },
      credentials: true,
    }
  : { origin: true, credentials: true };

// Security headers — CSP disabled (API-only server; CSP is a client concern)
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));

app.use(cors(corsOptions));

// Stripe webhook needs raw body — must be mounted BEFORE the JSON body parser
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));

// Body parsers — course admin payloads (curriculum, cohorts) need more room
app.use('/api/courses/admin', express.json({ limit: '256kb' }));
// Hands-on exercises carry learners' code (several files) and admin-authored tests.
app.use('/api/exercises', express.json({ limit: '256kb' }));
app.use('/api/playgrounds', express.json({ limit: '256kb' }));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(sanitizeBody);

// HTTP request logging in development
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Apply general rate limiting to all API routes
app.use('/api/', apiLimiter);

// Health check — includes MongoDB connection state
app.get('/api/health', (_req: Request, res: Response) => {
  const dbState = mongoose.connection.readyState;
  const dbOk    = dbState === 1;
  const status  = dbOk ? 200 : 503;
  res.status(status).json({
    success:   dbOk,
    message:   'DGH Tech Solutions API',
    db:        dbOk ? 'connected' : 'disconnected',
    timestamp: new Date(),
  });
});

// Short-lived cache for anonymous public reads (see middleware/publicCache.ts). A successful
// write under the same prefix clears it; the extra namespaces cover writes made elsewhere.
app.use('/api/settings',  publicCache('settings'));
app.use('/api/content',   publicCache('content'));
app.use('/api/services',  publicCache('services'));
app.use('/api/courses',   publicCache('courses'));
app.use('/api/resources', publicCache('resources', ['reviews']));
app.use('/api/reviews',   publicCache('reviews', ['resources']));   // reviews update resource ratings
app.use('/api/payments',  clearsPublicCache('courses'));             // webhooks take cohort seats

// Mount routes
app.use('/api/auth',       authRoutes);
app.use('/api/services',   serviceRoutes);
app.use('/api/content',    siteContentRoutes);
app.use('/api/contact',    contactRoutes);
app.use('/api/analytics',  analyticsRoutes);
app.use('/api/settings',   settingsRoutes);
app.use('/api/resources',  resourceRoutes);
app.use('/api/users',      userAuthRoutes);
app.use('/api/payments',   paymentRoutes);
app.use('/api/upload',     uploadRoutes);
app.use('/api/reviews',    reviewRoutes);
app.use('/api/progress',   progressRoutes);
app.use('/api/cart',       cartRoutes);
app.use('/api/coupons',    couponRoutes);
app.use('/api/payouts',    payoutRoutes);
app.use('/api/publishers', publisherRoutes);
app.use('/api/affiliates', affiliateRoutes);
app.use('/api/qr-codes',          qrCodeRoutes);
app.use('/api/tasks',             userTaskRoutes);
app.use('/api/job-applications',  jobApplicationRoutes);
app.use('/api/workspace',         workspaceInsightsRoutes);
app.use('/api/study-tracks',      studyTrackRoutes);
app.use('/api/courses',           courseRoutes);
app.use('/api/exercises',         exerciseRoutes);
app.use('/api/playgrounds',       playgroundRoutes);
app.use('/api/announcements',     announcementRoutes);
app.use('/api/share',             shareRoutes);
// Browser error reports from the site (logged as one JSON line; see clientErrorController).
app.post('/api/client-errors', clientErrorLimiter, reportClientError);

// Public QR redirect — outside /api/ prefix, rate-limited separately
app.get('/q/:slug', qrScanLimiter, redirect);

// Sitemap built from the database (nginx sends /sitemap.xml here); cached in memory for 10 minutes.
app.get('/sitemap.xml', sitemap);

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// Global error handler (must be last)
app.use(errorHandler);

const PORT = process.env.PORT || 8000;
const server = app.listen(PORT, () => {
  console.log(`DGH Tech Solutions API running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});

// Graceful shutdown: stop accepting connections, finish in-flight requests, close MongoDB.
let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received — shutting down gracefully`);
  server.close(() => {
    mongoose.connection.close(false).finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => console.error('[error] Unhandled promise rejection:', reason));

export default app;
