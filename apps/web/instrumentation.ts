export async function register() {
  // Apply database migrations once when the server starts.
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { dbReady } = await import('./lib/server/db');
    await dbReady();
  }
}
