export async function register() {
  // Environment validation uses Node APIs only; skip the Edge runtime (proxy).
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { validateEnv } = await import('./lib/env');
    validateEnv();
  }
}
