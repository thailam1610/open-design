# packages/cloud-contracts

Pure-TypeScript contracts shared by `apps/cloud-web`, `apps/cloud-gateway`,
and `apps/cloud-runner`.

- `api/*` — HTTP request/response DTOs.
- `sse/events.ts` — SSE event union sent to the browser.
- `ws/runner-protocol.ts` — versioned WebSocket protocol between the
  gateway and the runner.
- `ids.ts` — branded ID types for compile-time tenant safety.
- `auth.ts` — session shape, roles, and `roleAtLeast` helper.

## Boundary

This package must remain pure TS with **zero runtime dependencies**.
No Next.js, no Express, no Node fs/process, no Drizzle, no browser
APIs. Anything that needs a runtime belongs in a consumer package.

The versioning of `ws/runner-protocol.ts` is the most sensitive piece
here: changing the protocol requires bumping `RUNNER_PROTOCOL_VERSION`
and rolling out gateway + runner together (or keeping a compat shim).
