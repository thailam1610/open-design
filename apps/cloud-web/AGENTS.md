# apps/cloud-web

The cloud / multi-tenant Next.js app. Deployed to Vercel. **Not the
same as `apps/web`** (the local-first runtime).

## Layout

- `app/` — Next.js App Router routes:
  - `(public)`: `/`, `/login`
  - `(authenticated)`: `/dashboard`, `/onboarding/workspace`
  - `(workspace)`: `/w/[wsSlug]/...`
  - `api/auth/[...nextauth]` — Auth.js v5 OIDC handlers
  - `api/me`, `api/runners/pair`, `api/workspaces/[wsSlug]/...`
- `src/auth.ts` — Auth.js config + `loadSession()`.
- `src/tenant.ts` — `requireTenant` + `withTenantTx` (RLS-aware).
- `src/storage.ts` — R2/S3 presigning.
- `src/runner-token.ts` — issue/verify runner JWTs.
- `src/env.ts` — single env-access point.

## Boundary

This app may import `@open-design/cloud-contracts` (types) and
`@open-design/cloud-db` (schema + queries). It must not import from
the local-first stack (`apps/web`, `apps/daemon`, `packages/sidecar*`,
`packages/platform`, `packages/contracts`).

## Auth

Single Generic OIDC provider, configured via `AUTH_OIDC_*` env. To run
locally point at a Keycloak instance (compose snippet in the docs).
The provider id is fixed to `oidc`; the **label** (`AUTH_OIDC_NAME`) is
what users see on the sign-in button.

The session JWT is a *transport*; membership claims are re-derived from
the DB inside `loadSession()` on every request that needs them.

## Deployment

`vercel.cloud.json` (at the repo root) overrides the default vercel
config to build this app instead of `apps/web`. Set Vercel project
"Root Directory" to repo root and point at that config file.
