import { defineConfig } from 'drizzle-kit';

// Only used to generate SQL migrations from db/schema.ts (npm run db:generate).
// Migrations are applied automatically when the server starts.
export default defineConfig({
  dialect: 'postgresql',
  schema: './db/schema.ts',
  out: './db/migrations',
});
