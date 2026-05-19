# Open Design Cloud — Architecture

Status: **draft v0 — scaffolded but not production-ready.** This document
describes the target architecture of the cloud / multi-tenant fork of
Open Design (the local-first app remains untouched under `apps/web` and
`apps/daemon`).

The cloud fork lives in the same monorepo as parallel workspaces:

- `apps/cloud-web` — Next.js 16 (App Router) deployed to Vercel. Serves
  the marketing/auth/dashboard/editor UI **and** the multi-tenant HTTP +
  SSE API.
- `apps/cloud-gateway` — Long-running WebSocket service that brokers
  jobs between the cloud and self-hosted runners. Deployed on Fly.io /
  Railway / Render (any platform that supports persistent WebSockets).
- `apps/cloud-runner` — Node CLI (`od-runner`) installed by users on a
  laptop, VPS, or workstation. Connects out to `cloud-gateway` via
  authenticated WebSocket, spawns local agent CLIs, streams output.
- `packages/cloud-contracts` — Pure-TS HTTP DTOs, SSE event unions, and
  the runner WebSocket protocol. Shared by web, gateway, and runner.
- `packages/cloud-db` — Drizzle schema, migrations, typed query helpers.
  Backed by Neon (serverless Postgres) in production.

The local-first stack (`apps/web`, `apps/daemon`, `apps/desktop`,
`apps/packaged`) is **not modified** by this fork. Both stacks live in
parallel and share `packages/sidecar-proto`, `packages/platform`, and
similar low-level primitives only when boundaries permit.

---

## 1. High-level topology

```
                        ┌─────────────────────────────────────┐
                        │            Identity Provider         │
                        │      (Generic OIDC: Okta, Auth0,     │
                        │       Keycloak, Authentik, Entra)    │
                        └────────────────┬────────────────────┘
                                         │ OIDC (Authorization Code + PKCE)
                                         ▼
┌──────────┐  HTTPS    ┌──────────────────────────────────────┐
│ Browser  ├──────────►│            apps/cloud-web             │
│ (user)   │           │   Next.js 16 on Vercel                │
└──────────┘           │   • Auth.js v5 (OIDC)                 │
                        │   • Route handlers = HTTP API + SSE  │
                        │   • Server components fetch via DB   │
                        └──────┬───────────────┬───────────────┘
                               │ Drizzle/HTTP  │ S3 signed URLs
                               ▼               ▼
                        ┌──────────────┐  ┌──────────────────┐
                        │   Neon       │  │   R2 / S3        │
                        │   Postgres   │  │   (artifacts,    │
                        │   (multi-    │  │    uploads)      │
                        │    tenant)   │  │                  │
                        └──────┬───────┘  └──────────────────┘
                               │
                               │ shared row state
                               ▼
                        ┌──────────────────────────────────────┐
                        │         apps/cloud-gateway           │
                        │  Node WebSocket service              │
                        │  (Fly.io / Railway / Render)         │
                        │  • Runner registry (in Postgres)     │
                        │  • Job dispatch (Upstash Redis Q)    │
                        │  • Live event fan-out via SSE +      │
                        │    Postgres LISTEN/NOTIFY            │
                        └────────────┬─────────────────────────┘
                                     │ wss:// (runner-auth JWT)
                                     ▼
                        ┌──────────────────────────────────────┐
                        │          apps/cloud-runner           │
                        │  od-runner pair / od-runner run      │
                        │  • Spawns claude/codex/pi CLIs       │
                        │  • Owns its local filesystem         │
                        │  • Streams stdout/stderr/file events │
                        │  Runs on user's laptop or VPS.       │
                        └──────────────────────────────────────┘
```

### Why this shape?

1. **Vercel is great for stateless Next.js + Postgres**, but it cannot host
   long-lived WebSockets that fan out to thousands of runners. Splitting
   the gateway out keeps `cloud-web` on Vercel's serverless model.
2. **Bring-your-own-runner** lets us ship cloud collab + SSO **without
   solving the sandbox problem**. The agent CLIs still execute on hardware
   the customer owns. We never run untrusted shell on shared infra.
3. **All persistent state lives in Postgres**, including runner heartbeats,
   pending jobs, and chat messages. The gateway is stateless modulo
   in-memory routing tables and can be re-started or horizontally scaled.

---

## 2. Multi-tenancy model

### Entities

```
User ──┬── Membership ── Workspace ──┬── Project ── Conversation ── Message
       │                              ├── Runner
       │                              ├── DesignSystem
       │                              └── ApiKey (workspace-scoped)
       │
       └── Account (OIDC identity, 1..N per user)
```

- **User** — global identity, created on first OIDC login.
- **Account** — links a User to an OIDC subject. A user may have multiple
  (`google:1234`, `okta:abc`, ...) but each `(provider, subject)` is unique.
- **Workspace** — the tenant boundary. Everything billable, every project,
  every runner, every artifact is scoped to a single workspace.
- **Membership** — user ↔ workspace edge with `role ∈ {owner, admin,
  member, viewer}`. A user can belong to many workspaces.
- **Project** — clone of the local-first `projects` table, but `(id,
  workspace_id)` instead of `id` alone. Owns conversations and artifacts.
- **Runner** — a registered `od-runner` instance, owned by exactly one
  workspace, paired via a one-time code.
- **ApiKey** — server-to-server keys (CI, scripts) scoped to a workspace.

### Authorization rules

All API access goes through one resolver:

```
resolveSession(req) -> { user, workspaceId, role }
```

Every query path is **derived from `workspaceId`**. We do not let the
client pick which workspace an entity belongs to without the resolver
asserting membership. Postgres row-level security (RLS) is configured as
a defence-in-depth — even a bug in app code cannot leak rows across
workspaces because the connection sets `app.current_workspace` per
request and policies filter on it.

### Data isolation strategy

- **Shared schema, workspace_id column on every row.** This is the
  standard SaaS approach. Cheap, simple, easy to query analytics.
- **Per-workspace S3 prefix.** Object keys are
  `workspaces/<wsId>/projects/<projectId>/...`. Signed URLs are scoped
  per request.
- **Per-runner secrets.** Runners get a workspace-scoped JWT at pairing
  time. The cloud never sees the user's `ANTHROPIC_API_KEY` — that lives
  on the runner machine.

---

## 3. Authentication (Generic OIDC)

We use **Auth.js v5** (NextAuth successor) configured with a single
`Generic OIDC` provider read from env at boot:

```
AUTH_OIDC_ISSUER_URL=...        # e.g. https://accounts.google.com or okta domain
AUTH_OIDC_CLIENT_ID=...
AUTH_OIDC_CLIENT_SECRET=...
AUTH_OIDC_SCOPES=openid email profile
AUTH_OIDC_NAME=Acme SSO         # button label
```

Flow:

1. User clicks "Sign in" → redirected to IdP authorize endpoint
   (`response_type=code`, PKCE).
2. Callback at `/api/auth/callback/oidc` exchanges the code for ID
   token + access token.
3. We extract `sub` (subject), `email`, `name`, `picture` from ID token,
   upsert `users` and `accounts`, then issue a server-side session
   stored as an HttpOnly cookie (`__Host-od.session`).
4. If the user belongs to zero workspaces, the post-login flow lands on
   `/onboarding/workspace` to create one.

We deliberately **only support OIDC** in v1. SAML 2.0 is a v2 candidate
via BoxyHQ Jackson if customers demand it. Email magic links are a
fallback for self-hosters who do not have an IdP — also v2.

### Session shape

Sessions are JWT-encoded for cross-region statelessness, signed with
`AUTH_SECRET`, refreshed on access. Token contains: `userId`, `email`,
`activeWorkspaceId`. Membership/role is **always re-checked against the
database per request** — we never trust workspace claims in a stale JWT.

---

## 4. Data layer (Postgres / Drizzle)

Database: **Neon** (serverless Postgres, branching, autoscaling). Local
dev: any Postgres 15+ (Docker Compose recipe shipped with the runner).

ORM: **Drizzle** — pure-TS, no codegen runtime, edge-compatible, fits
Vercel's connection limits when paired with Neon's HTTP driver
(`@neondatabase/serverless`).

Migrations: `drizzle-kit migrate`. Migrations live in
`packages/cloud-db/drizzle/`. CI runs `drizzle-kit check` to refuse PRs
that mutate schema without a migration.

See `packages/cloud-db/src/schema.ts` for the canonical schema. Key
tables:

| Table | Purpose |
| --- | --- |
| `users` | Global identity. |
| `accounts` | OIDC subject → user mapping. |
| `sessions` | Active server sessions (for revocation). |
| `workspaces` | Tenants. |
| `memberships` | user × workspace × role. |
| `invites` | Pending invites by email. |
| `projects` | Per-workspace projects. |
| `conversations` | Chats within a project. |
| `messages` | Chat messages + attachments + produced files. |
| `artifacts` | Files produced by runners, addressable in object storage. |
| `runners` | Registered runners (token hash, last seen, online flag). |
| `runner_jobs` | Queued/in-flight/finished jobs dispatched to runners. |
| `api_keys` | Workspace-scoped programmatic tokens. |
| `audit_log` | Append-only audit trail (login, role change, runner pair). |

RLS policies are defined in `packages/cloud-db/drizzle/rls.sql` and
enforced via `SET LOCAL app.current_workspace = '...'` at the start of
every request handler (`withTenant(req, async tx => ...)`).

---

## 5. Object storage

Cloudflare R2 (S3-compatible) is the default. We use:

- `PUT` via presigned URL from the browser (no proxy through Vercel).
- `GET` via signed URL for downloads.
- Keys: `workspaces/<wsId>/projects/<pid>/artifacts/<aid>/<name>` and
  `workspaces/<wsId>/uploads/<userId>/<uuid>/<name>`.
- Lifecycle rules: `tmp/*` expires after 24 h. Per-workspace storage
  quota tracked in `workspaces.storage_bytes` (best-effort, async).

The runner uploads produced files directly to R2 with short-lived
signed URLs requested from the gateway when a job starts.

---

## 6. Runner protocol

The runner is the heart of "bring your own compute". It runs locally,
spawns agent CLIs the same way `apps/daemon` does today, and streams
stdout/stderr/produced-files back to the cloud.

### Pairing

1. User runs `od-runner pair`.
2. The CLI prints a device code and a short URL
   (`https://cloud/od/runners/pair?code=ABCD-1234`).
3. The user opens the URL, picks a workspace, and confirms.
4. Cloud issues a workspace-scoped JWT (`scope=runner.execute`,
   `aud=gateway`, no expiry but rotatable, hashed at rest).
5. Runner persists the JWT to `~/.config/od-runner/credentials.json`
   (0600 permissions).

### Connection

```
runner ──wss──► cloud-gateway:443  (Authorization: Bearer <runner-jwt>)
              │
              ▼
       gateway validates JWT, looks up runner_id,
       marks `runners.online = true, last_heartbeat_at = now()`
```

Heartbeat every 15 s. Gateway marks runner offline after 60 s of
silence. Multiple concurrent connections per runner are rejected (a new
connection evicts the old one to handle network changes cleanly).

### Job dispatch

```
1. Web POST /api/.../messages with prompt
   ├─ insert message row (status=pending)
   ├─ insert runner_jobs row with project context
   └─ NOTIFY gateway_jobs '<jobId>'

2. Gateway receives NOTIFY (or polls if NOTIFY missed)
   └─ picks a runner for that workspace (online, least-loaded)
   └─ sends WS frame: { type: 'job.start', jobId, ... }

3. Runner receives job.start
   ├─ ensures `~/.od-runner/projects/<wsId>/<projectId>/` exists
   ├─ syncs project files from R2 if changed (etag check)
   ├─ spawns claude/codex/pi with prompt
   └─ for each stdout chunk, WS frame: { type: 'job.event', ... }

4. Gateway receives job.event
   ├─ writes to `messages.events_json` (append) and
   │  appends to an SSE channel keyed by `(workspace, project, conv)`
   └─ NOTIFY message_events '<msgId>'

5. Web's SSE handler at /api/.../messages/[id]/events
   LISTENs on Postgres + emits to browser.

6. Runner finishes
   ├─ uploads produced files to R2
   └─ WS frame: { type: 'job.end', status: 'ok'|'error', files: [...] }
```

The runner is **also responsible for project file state**. The cloud
stores the metadata (which files exist, their hash, where to download)
but the runner is the source of truth for binary content. Closing the
loop: when the user opens a project in the browser, the web app shows
the file tree from R2 (read-through), and any "open in editor" action
either streams the file from R2 (read-only preview) or requires a
runner to be online (full editor).

### Protocol

Defined in `packages/cloud-contracts/src/ws/runner-protocol.ts` as a
discriminated union. Versioned with `protocol: 1` field; mismatches
close the socket with code `4001`.

---

## 7. UI surface (apps/cloud-web)

Routes (App Router):

```
/                           Marketing splash; CTA to sign in
/login                      Auth.js OIDC entry
/onboarding/workspace       First-time workspace creation
/dashboard                  Workspace switcher + recent projects
/w/[wsSlug]                 Workspace home
/w/[wsSlug]/projects        Project list
/w/[wsSlug]/projects/new    Create project
/w/[wsSlug]/p/[pid]         Editor (ports apps/web's main UI)
/w/[wsSlug]/runners         Manage paired runners
/w/[wsSlug]/members         Team / invites
/w/[wsSlug]/settings        Workspace settings (SSO domain, billing,…)
/account                    Personal settings
```

API (route handlers under `app/api`):

```
POST   /api/auth/[...nextauth]      Auth.js
GET    /api/me                       Session user + memberships
POST   /api/workspaces               Create workspace
GET    /api/workspaces/[w]/projects  List projects
POST   /api/workspaces/[w]/projects  Create
…/conversations              CRUD
…/conversations/[c]/messages POST = send; GET (SSE) = subscribe
GET    /api/workspaces/[w]/runners   List
POST   /api/workspaces/[w]/runners/pair  Issue pairing code
POST   /api/runners/pair/confirm     Runner confirms code
```

UI is ported from `apps/web` incrementally. v1 ships with create
project, chat (relayed to runner), file tree (R2-backed), and
preview. Advanced features (design system manager, FigJam import) come
later.

---

## 8. Security model

- **Transport**: TLS-only everywhere. HSTS on cloud-web; gateway accepts
  wss only.
- **Cookies**: `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Lax`.
- **CSRF**: Auth.js built-in double-submit + state for OIDC.
- **XSS**: React, plus a strict CSP including `connect-src` for the
  gateway, R2, and IdP discovery.
- **Authorization**: every request goes through `withTenant` which
  resolves session + role + sets RLS GUC.
- **Audit log**: writes on login, workspace create, member invite,
  member role change, runner pair, runner revoke, api key issue.
- **Rate limits**: per-user and per-workspace, enforced at the edge via
  `@vercel/kv` (or Upstash Redis). 60 req/min login, 600 req/min chat.
- **Secrets**: runner JWTs hashed (Argon2id) at rest. Cookie session
  signing key is `AUTH_SECRET`, rotated quarterly. R2 keys are
  workspace-scoped and never exposed to clients (signed URLs only).

The cloud **never** receives the user's `ANTHROPIC_API_KEY` or any
agent provider credentials. Those live on the runner.

---

## 9. Local development

```
docker compose -f apps/cloud-web/docker/dev.yml up -d   # postgres + minio
pnpm --filter @open-design/cloud-db migrate
pnpm --filter @open-design/cloud-web dev                # http://localhost:3000
pnpm --filter @open-design/cloud-gateway dev            # ws://localhost:3001
pnpm --filter @open-design/cloud-runner dev pair        # interactive pair
```

For OIDC in dev we recommend running a local Keycloak (compose snippet
in `apps/cloud-web/docker/dev.yml`). Production uses whatever IdP the
customer configures.

---

## 10. Deployment

| Component | Platform | Notes |
| --- | --- | --- |
| `apps/cloud-web` | Vercel | `vercel.cloud.json` selects this build. |
| Postgres | Neon | One project per environment; previews use Neon branches. |
| Object storage | Cloudflare R2 | S3-compatible; signed URLs from edge runtime. |
| Redis (rate limit + pub/sub) | Upstash | Optional; pg LISTEN is the fallback. |
| `apps/cloud-gateway` | Fly.io | 2 regions, autoscale 1–10. Sticky on `runner_id`. |
| `apps/cloud-runner` | npm package `@open-design/cloud-runner` + Homebrew tap | Users self-install. |

Secrets are managed in Vercel/Fly env panels. Rotation procedures live
in `docs/cloud-runbooks/`.

---

## 11. What v1 explicitly does **not** include

- SAML 2.0 (v2 — BoxyHQ Jackson).
- SCIM provisioning (v2).
- Audit log UI (data is captured, UI in v2).
- Billing / Stripe (v2).
- Email magic-link fallback (v2).
- Server-side agent execution / sandboxed runners (we may add a
  Firecracker-backed pool in v3 for managed-runner offering).
- Migration tool from local `.od/app.sqlite` → cloud (v2; planned at
  `tools/migrate-local-to-cloud`).

---

## 12. Open questions

- **Realtime collaboration on a single document.** Yjs/Liveblocks? Out
  of scope for v1.
- **Search.** Postgres FTS for v1; pgvector for embeddings in v2.
- **Egress costs for R2 reads from Vercel.** Investigate Cloudflare
  Workers edge proxy.
- **Runner version compatibility.** We will use semver and a compat
  matrix exposed at `/api/runner-compat`.

---

## 13. Glossary

- **Workspace** — tenant. The boundary inside which all projects and
  collaboration happen.
- **Runner** — a registered installation of `od-runner` that the cloud
  dispatches jobs to.
- **Job** — one unit of work for the runner; usually a chat turn.
- **Artifact** — a file produced by a runner, addressable in R2.

---

Authoritative source for cross-cutting decisions. When you touch the
cloud workspaces, update this doc in the same PR.
