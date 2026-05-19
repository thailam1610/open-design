import type { Config } from 'drizzle-kit';

const url = process.env.DATABASE_URL;
if (!url) {
  // Fail loudly during migrate; harmless during typecheck because Config
  // is just a value.
  // eslint-disable-next-line no-console
  console.warn('DATABASE_URL is not set; drizzle-kit will use a placeholder.');
}

export default {
  schema: './src/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: url ?? 'postgres://placeholder@localhost:5432/placeholder',
  },
  strict: true,
  verbose: true,
} satisfies Config;
