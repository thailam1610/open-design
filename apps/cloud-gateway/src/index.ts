import http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@open-design/cloud-db';
import {
  RUNNER_CLOSE_AUTH_FAILED,
  RUNNER_CLOSE_PROTOCOL_MISMATCH,
  RUNNER_PROTOCOL_VERSION,
  parseRunnerFrame,
  type GatewayToRunnerFrame,
  type RunnerToGatewayFrame,
} from '@open-design/cloud-contracts';
import pino from 'pino';
import { env } from './env';
import { verifyRunnerJwt } from './auth';
import { RunnerRegistry } from './registry';

const log = pino({ name: 'cloud-gateway' });
const registry = new RunnerRegistry();

const httpServer = http.createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end(`ok runners=${registry.size()}\n`);
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({ noServer: true });

import type { RunnerClaims } from './auth';

// Per-socket claims map keyed by the WebSocket instance. We avoid
// stuffing claims onto the IncomingMessage to keep types clean.
const claimsBySocket = new WeakMap<WebSocket, RunnerClaims>();

httpServer.on('upgrade', async (req, socket, head) => {
  try {
    const auth = req.headers['authorization'];
    if (!auth?.startsWith('Bearer ')) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    const token = auth.slice('Bearer '.length).trim();
    const claims = await verifyRunnerJwt(token);
    wss.handleUpgrade(req, socket, head, (ws) => {
      claimsBySocket.set(ws, claims);
      wss.emit('connection', ws, req);
    });
  } catch (err) {
    log.warn({ err }, 'upgrade rejected');
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
  }
});

function send(ws: WebSocket, frame: GatewayToRunnerFrame): void {
  ws.send(JSON.stringify(frame));
}

wss.on('connection', async (ws: WebSocket) => {
  const claims = claimsBySocket.get(ws);
  if (!claims) {
    ws.close(RUNNER_CLOSE_AUTH_FAILED, 'no claims');
    return;
  }
  const db = getDb({ databaseUrl: env().DATABASE_URL, edge: false });
  const now = Date.now();
  registry.add({
    ws,
    runnerId: claims.runnerId,
    workspaceId: claims.workspaceId,
    connectedAt: now,
    lastHeartbeatAt: now,
  });
  await db
    .update(schema.runners)
    .set({ online: true, lastHeartbeatAt: new Date() })
    .where(eq(schema.runners.id, claims.runnerId));

  send(ws, {
    protocol: RUNNER_PROTOCOL_VERSION,
    type: 'welcome',
    runnerId: claims.runnerId,
    workspaceId: claims.workspaceId,
    serverTime: new Date().toISOString(),
  });

  ws.on('message', async (raw) => {
    let frame: RunnerToGatewayFrame;
    try {
      frame = parseRunnerFrame(raw.toString('utf8'));
    } catch (err) {
      log.warn({ err }, 'bad frame');
      ws.close(RUNNER_CLOSE_PROTOCOL_MISMATCH, 'bad frame');
      return;
    }
    await handleRunnerFrame(claims.runnerId, frame);
  });

  ws.on('close', async () => {
    registry.remove(claims.runnerId);
    await db
      .update(schema.runners)
      .set({ online: false })
      .where(eq(schema.runners.id, claims.runnerId));
  });

  ws.on('error', (err) => {
    log.warn({ err, runnerId: claims.runnerId }, 'ws error');
  });
});

async function handleRunnerFrame(
  runnerId: string,
  frame: RunnerToGatewayFrame,
): Promise<void> {
  const db = getDb({ databaseUrl: env().DATABASE_URL, edge: false });
  switch (frame.type) {
    case 'hello': {
      await db
        .update(schema.runners)
        .set({ version: frame.runnerVersion, platform: frame.platform })
        .where(eq(schema.runners.id, runnerId));
      break;
    }
    case 'heartbeat': {
      registry.touchHeartbeat(runnerId, Date.now());
      await db
        .update(schema.runners)
        .set({ lastHeartbeatAt: new Date() })
        .where(eq(schema.runners.id, runnerId));
      break;
    }
    case 'job.ack': {
      await db
        .update(schema.runnerJobs)
        .set({
          status: frame.accepted ? 'running' : 'failed',
          error: frame.accepted ? null : frame.reason ?? 'runner declined',
          startedAt: new Date(),
        })
        .where(eq(schema.runnerJobs.id, frame.jobId));
      break;
    }
    case 'job.event': {
      // For v1 we persist nothing here; events stream to SSE clients via
      // Postgres NOTIFY. A future commit will wire `pg_notify` on the
      // appropriate channel keyed by `(workspaceId, conversationId)`.
      await db.execute(
        sql`SELECT pg_notify('runner_event', ${JSON.stringify({
          jobId: frame.jobId,
          event: frame.event,
        })}::text)`,
      );
      break;
    }
    case 'job.end': {
      await db
        .update(schema.runnerJobs)
        .set({
          status: frame.status,
          error: frame.error ?? null,
          endedAt: new Date(),
        })
        .where(eq(schema.runnerJobs.id, frame.jobId));
      await db.execute(
        sql`SELECT pg_notify('runner_event', ${JSON.stringify({
          jobId: frame.jobId,
          end: { status: frame.status, error: frame.error ?? null },
        })}::text)`,
      );
      break;
    }
    default: {
      const _exhaustive: never = frame;
      void _exhaustive;
    }
  }
}

setInterval(() => {
  const stale = registry.reapStale(Date.now(), env().HEARTBEAT_TIMEOUT_MS);
  for (const s of stale) {
    try {
      s.ws.close(1000, 'idle');
    } catch {
      /* ignore */
    }
  }
}, env().HEARTBEAT_INTERVAL_MS).unref?.();

httpServer.listen(env().PORT, () => {
  log.info({ port: env().PORT }, 'cloud-gateway listening');
});
