'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

// Replaces the root layout when it fails, so global CSS and fonts are not available here:
// styles are inline and follow the OS colour scheme.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
          colorScheme: 'light dark',
          padding: 24,
        }}
      >
        <title>Something went wrong | Injaazh ERP</title>
        <div style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ fontSize: 14, opacity: 0.7, margin: 0, lineHeight: 1.6 }}>
            The application could not be loaded. Please try again, and contact an administrator if the problem
            continues.
          </p>
          {digest && <p style={{ fontSize: 11, opacity: 0.5, fontFamily: 'monospace' }}>Reference: {digest}</p>}
          <button
            onClick={() => retry()}
            style={{
              marginTop: 20,
              padding: '10px 22px',
              border: 0,
              borderRadius: 14,
              background: '#0c6b6f',
              color: '#fff',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
