/**
 * Validates required configuration at startup so a misconfigured deployment
 * fails fast with a clear message instead of failing on the first login/payment.
 * Never logs secret values.
 */
export function validateEnv(env: NodeJS.ProcessEnv = process.env): void {
  const isProd = env.NODE_ENV === 'production';
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!env.MONGO_URI) errors.push('MONGO_URI is not set.');

  const secret = env.JWT_SECRET ?? '';
  if (!secret) errors.push('JWT_SECRET is not set.');
  else if (secret.length < 32) (isProd ? errors : warnings).push('JWT_SECRET should be at least 32 characters (64 random bytes recommended).');

  if (isProd) {
    if (!env.FRONTEND_URL) errors.push('FRONTEND_URL is not set (used for CORS and Stripe redirect URLs).');
    if (!env.STRIPE_SECRET_KEY) warnings.push('STRIPE_SECRET_KEY is not set — paid checkout will be unavailable.');
    else if (env.STRIPE_SECRET_KEY.startsWith('sk_test_')) warnings.push('STRIPE_SECRET_KEY is a test key in production.');
    if (!env.STRIPE_WEBHOOK_SECRET) warnings.push('STRIPE_WEBHOOK_SECRET is not set — paid enrollments rely on the success-page verification only.');
    else if (!env.STRIPE_WEBHOOK_SECRET.startsWith('whsec_')) warnings.push('STRIPE_WEBHOOK_SECRET does not look like a Stripe signing secret (whsec_…).');
    if (env.FRONTEND_URL && !env.FRONTEND_URL.startsWith('https://')) warnings.push('FRONTEND_URL is not https:// — Stripe live mode and secure cookies require HTTPS.');

    const s3 = ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'AWS_S3_BUCKET'];
    const s3Set = s3.filter(k => env[k]);
    if (s3Set.length === 0) warnings.push('S3 is not configured — file uploads are disabled (admins can still paste image/PDF URLs).');
    else if (s3Set.length < s3.length) errors.push(`S3 is partly configured — missing ${s3.filter(k => !env[k]).join(', ')}.`);

    if (env.TRUST_PROXY !== undefined && !/^\d+$/.test(env.TRUST_PROXY)) errors.push('TRUST_PROXY must be a whole number (proxies in front of the API).');
  }

  for (const w of warnings) console.warn(`[config] warning: ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`[config] error: ${e}`);
    if (isProd) {
      console.error('[config] Refusing to start with invalid production configuration.');
      process.exit(1);
    }
  }
}
