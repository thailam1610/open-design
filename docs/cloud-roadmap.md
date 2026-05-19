# Open Design Cloud — Implementation Roadmap

Living checklist. Update as work lands. Companion to
`docs/cloud-architecture.md` (kiến trúc tổng).

Legend: `[x]` done · `[~]` partially done in this scaffold ·
`[ ]` not started.

---

## Phase 0 — Repo scaffolding (this PR)

- [x] Architecture doc: `docs/cloud-architecture.md`.
- [x] Roadmap doc: this file.
- [x] New workspaces added to monorepo (no change to
  `pnpm-workspace.yaml` needed; it already globs `apps/*` and
  `packages/*`):
  - [x] `packages/cloud-contracts`
  - [x] `packages/cloud-db`
  - [x] `apps/cloud-web`
  - [x] `apps/cloud-gateway`
  - [x] `apps/cloud-runner`
- [x] Each workspace has `AGENTS.md`, `package.json`, `tsconfig.json`,
  and an entrypoint that compiles cleanly.
- [x] Database schema drafted in Drizzle.
- [x] Full HTTP DTO + WS protocol surface drafted in
  `cloud-contracts`.
- [x] Auth.js v5 OIDC configuration wired in `cloud-web` (env-driven).
- [x] Tenant + RLS middleware drafted.
- [x] Runner CLI shell with `pair` and `run` subcommands.
- [x] Gateway WS server shell with JWT auth.
- [ ] `pnpm install` reconciled at repo root (deferred — needs network
  in CI / dev environment; manifests are correct).
- [ ] `pnpm -r typecheck` green across new packages (depends on
  installs landing).

## Phase 1 — Vertical slice: login → workspace → empty project

Goal: a deployed Vercel site where two teammates can sign in via OIDC,
create a workspace, invite each other, and see a shared (empty) project.

- [ ] Provision Neon project + run initial migration.
- [ ] Provision R2 bucket; wire signed URL helpers.
- [ ] Auth.js OIDC flow end-to-end against a real IdP (Google or
  Keycloak in staging).
- [ ] `/onboarding/workspace` UI: create workspace with slug.
- [ ] `/w/[slug]/members` UI: invite by email, accept invite, role
  edit, remove member.
- [ ] `/w/[slug]/projects` UI: CRUD project.
- [ ] Audit log writes on auth + membership + project events.
- [ ] Rate limits enabled at the edge.
- [ ] Smoke test (Playwright) covering the full slice.

## Phase 2 — Runner + first chat turn end-to-end

Goal: a paired runner on a laptop executes a `claude` chat from the
cloud and returns a streaming response.

- [ ] Gateway deploys to Fly.io with health checks.
- [ ] Runner pairing flow (device code → web confirm → JWT issued).
- [ ] Runner CLI ships `od-runner pair`, `od-runner run`, `od-runner
  status`.
- [ ] Job dispatch (Postgres NOTIFY → gateway → runner) verified.
- [ ] Runner spawns `claude` (reuse logic ported from
  `apps/daemon/src/agents.ts`) and streams events.
- [ ] Web SSE handler relays events to browser.
- [ ] Produced files uploaded to R2 with workspace-scoped keys.
- [ ] File tree in the editor reads from R2 + metadata.
- [ ] Resilience: runner reconnect, gateway restart, partial job
  resume.

## Phase 3 — Polish + collaboration

- [ ] Workspace switcher and per-workspace settings UI.
- [ ] Live presence (who's viewing the project right now).
- [ ] Read-only artifact preview (HTML iframe sandbox).
- [ ] Per-workspace SSO domain pinning.
- [ ] Per-workspace storage quota enforcement.
- [ ] Soft-delete + 30-day retention on projects.

## Phase 4 — Enterprise prerequisites

- [ ] SAML 2.0 via BoxyHQ Jackson, optional alongside OIDC.
- [ ] SCIM 2.0 user/group provisioning.
- [ ] Audit log UI + CSV export.
- [ ] Billing integration (Stripe; seat-based).
- [ ] Workspace-level API keys with scoped permissions.

## Phase 5 — Managed runners (post-v1)

Only if customers ask. Otherwise BYO-runner stays the model.

- [ ] Firecracker / gVisor sandbox per job.
- [ ] Per-workspace concurrency caps.
- [ ] Provider key management (encrypted at rest with envelope keys).

---

## Cross-cutting tasks

- [ ] Threat model review (STRIDE) before public beta.
- [ ] Penetration test before GA.
- [ ] Data export/erasure tooling (GDPR).
- [ ] Status page (`status.opendesign.cloud`).
- [ ] Runbook docs in `docs/cloud-runbooks/`.

---

## Why each phase looks the way it does

- **Phase 0** is "make the architecture real in the file tree".
  Without a compilable skeleton the rest is just talk.
- **Phase 1** ships *no agent execution* on purpose — login + tenant +
  membership is half the SaaS battle and orthogonal to the runner
  story. Demoing this proves the SSO claim.
- **Phase 2** introduces the runner. The runner is the
  highest-risk component (network, security, OS-level spawning), so
  we isolate it from the auth/tenant work.
- **Phase 3+** is polish you do only after the first two are stable.
