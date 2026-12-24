/**
 * Startup validation of environment variables.
 *
 * Called once from instrumentation.ts when the server starts. In production a missing
 * or unsafe required value stops the server with a clear message, instead of failing
 * later on the first request (or silently sending password-reset links to localhost).
 * In development the same problems are only logged as warnings.
 */

interface EnvRule {
  name: string;
  required: 'always' | 'production' | 'optional';
  description: string;
  validate?: (value: string) => string | null;
}

const isUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? null : 'must start with http:// or https://';
  } catch {
    return 'must be a full URL, e.g. https://erp.example.com';
  }
};

const minLength = (n: number) => (value: string) =>
  value.length >= n ? null : `must be at least ${n} characters long`;

const RULES: EnvRule[] = [
  {
    name: 'MONGODB_URI',
    required: 'always',
    description: 'MongoDB connection string',
    validate: (v) => (/^mongodb(\+srv)?:\/\//.test(v) ? null : 'must start with mongodb:// or mongodb+srv://'),
  },
  { name: 'JWT_SECRET', required: 'always', description: 'session signing secret', validate: minLength(32) },
  { name: 'NEXTAUTH_URL', required: 'production', description: 'public URL of the app (reset links, CORS)', validate: isUrl },
  { name: 'APP_URL', required: 'optional', description: 'public URL of the app (CORS)', validate: isUrl },
  { name: 'NEXT_PUBLIC_APP_URL', required: 'optional', description: 'public URL used in outreach tracking links', validate: isUrl },
  { name: 'CRON_SECRET', required: 'production', description: 'shared secret for /api/outreach/cron/*', validate: minLength(32) },
  { name: 'ENCRYPTION_KEY', required: 'optional', description: 'settings encryption key', validate: minLength(32) },
  { name: 'SCREENSHOT_S3_ENDPOINT', required: 'optional', description: 'private storage for work timer pictures; the timer takes none without it' },
  { name: 'NEXT_PUBLIC_SENTRY_DSN', required: 'optional', description: 'Sentry error monitoring DSN', validate: isUrl },
];

export function validateEnv(): void {
  const isProduction = process.env.NODE_ENV === 'production';
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const rule of RULES) {
    const value = process.env[rule.name]?.trim();
    const mustExist = rule.required === 'always' || (rule.required === 'production' && isProduction);

    if (!value) {
      if (mustExist) errors.push(`${rule.name} is missing (${rule.description})`);
      else if (rule.required === 'production') warnings.push(`${rule.name} is not set (${rule.description}); required in production`);
      continue;
    }

    const problem = rule.validate?.(value);
    if (problem) {
      (mustExist ? errors : warnings).push(`${rule.name} ${problem}`);
    }
  }

  // Disables certificate checks for every outgoing HTTPS/TLS connection (MongoDB, email APIs, AI).
  // Warn rather than fail so production keeps running, but it should never be set.
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    warnings.push(
      'NODE_TLS_REJECT_UNAUTHORIZED=0 turns off TLS certificate checks for all outgoing connections; remove it'
    );
  }
  // Allowed so a production build can be tested locally, but reset links would point to localhost.
  if (isProduction && /localhost|127\.0\.0\.1/.test(process.env.NEXTAUTH_URL || '')) {
    warnings.push('NEXTAUTH_URL points to localhost; password-reset links will not work for real users');
  }

  for (const warning of warnings) console.warn(`[env] ${warning}`);

  if (errors.length > 0) {
    const message = `[env] Invalid environment configuration:\n - ${errors.join('\n - ')}\nSee .env.example.`;
    if (isProduction) throw new Error(message);
    console.warn(message);
  }
}
