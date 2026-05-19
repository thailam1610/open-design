# apps/cloud-gateway

Long-running Node WebSocket server. Bridges Open Design Cloud and
self-hosted runners.

## Layout

- `src/index.ts` — entrypoint. Boots HTTP+WS server.
- `src/auth.ts` — runner JWT verification.
- `src/registry.ts` — in-memory runner connection registry.
- `src/env.ts` — env access.

## Deployment

This service cannot run on Vercel's serverless. Deploy to Fly.io,
Railway, Render, or any platform with persistent WebSocket support.
The provided Dockerfile builds a small image; health checks live at
`/healthz`.

## Boundary

May depend on `@open-design/cloud-contracts` and `@open-design/cloud-db`
only. Does not import from the local-first stack or from
`apps/cloud-web`.

## Protocol versioning

The WS protocol is versioned in
`packages/cloud-contracts/src/ws/runner-protocol.ts`. Bumping
`RUNNER_PROTOCOL_VERSION` requires a coordinated runner rollout.
