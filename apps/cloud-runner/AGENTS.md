# apps/cloud-runner

The `od-runner` CLI. Users install this on a machine they control,
pair it with their workspace, and the runner connects out to the
cloud-gateway over WebSocket to receive and execute jobs.

## Layout

- `src/cli.ts` — CLI entrypoint. Subcommands: `pair`, `run`, `status`,
  `logout`.
- `src/pair.ts` — device-code OAuth-ish flow against
  `/api/runners/pair` on cloud-web.
- `src/run.ts` — long-lived WS client with reconnect + heartbeat. The
  job execution path is currently a stub — actual agent spawning will
  be ported from `apps/daemon/src/agents.ts`.
- `src/credentials.ts` — 0600 credentials file under
  `$XDG_CONFIG_HOME/od-runner/credentials.json`.

## Distribution

- npm: `npm install -g @open-design/cloud-runner`
- Homebrew: tap to be created at `opendesign/tap`
- Docker: `ghcr.io/opendesign/cloud-runner:latest` for VPS deployments

## Boundary

May import `@open-design/cloud-contracts` only. Does **not** import
from `apps/cloud-web`, `apps/cloud-gateway`, or `apps/daemon`. The
agent spawn logic will be a copy/port from `apps/daemon` (not a
runtime dependency), keeping the runner publishable without dragging
in the full monorepo.
