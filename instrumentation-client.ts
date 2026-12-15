import * as Sentry from '@sentry/nextjs';

// Browser-side error monitoring. Does nothing unless NEXT_PUBLIC_SENTRY_DSN is set at build time.
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV,
  tracesSampleRate: 0.1,
  // ERP data: never send user details, cookies (session token), headers, query strings or
  // request/response bodies (financial records, passwords) to Sentry.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    genAI: { inputs: false, outputs: false },
  },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
