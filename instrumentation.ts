import * as Sentry from '@sentry/nextjs';

export async function register() {
  // Environment validation and Sentry use Node APIs; the proxy also runs on Node.js in Next.js 16.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { validateEnv } = await import('./lib/env');
    validateEnv();
    await import('./sentry.server.config');
  }
}

// Reports errors thrown in Server Components, route handlers, server actions and the proxy.
export const onRequestError = Sentry.captureRequestError;
