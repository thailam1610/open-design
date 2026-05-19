# packages/cloud-db

Drizzle-based schema and Postgres client for the cloud fork.

- `src/schema.ts` — single source of truth for tables. Mutate this and
  generate a migration; never write raw SQL DDL elsewhere.
- `src/client.ts` — typed `getDb()` factory. Two flavours: edge (HTTP
  driver, for Vercel route handlers) and Node (pool, for gateway and
  scripts).
- `drizzle/rls.sql` — defence-in-depth row-level security policies.
  Apply once per database after the first migration.

## Workflow

```
pnpm --filter @open-design/cloud-db generate    # create migration from schema
pnpm --filter @open-design/cloud-db migrate     # apply
pnpm --filter @open-design/cloud-db studio      # web UI for inspection
```

## Boundary

This package depends on Drizzle, Neon, and pg drivers only. It must
not import from any `apps/*` package. It is consumed by
`apps/cloud-web`, `apps/cloud-gateway`, and any cron/CLI tooling.
