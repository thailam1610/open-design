import WebSocket from 'ws';
import os from 'node:os';
import {
  RUNNER_PROTOCOL_VERSION,
  parseGatewayFrame,
  type GatewayJobStartFrame,
  type RunnerToGatewayFrame,
} from '@open-design/cloud-contracts';
import { readCredentials } from './credentials';
import pino from 'pino';

const VERSION = '0.1.0';

const log = pino({ name: 'od-runner' });

export async function runServe(): Promise<void> {
  const creds = await readCredentials();
  if (!creds) {
    process.stderr.write('No credentials. Run `od-runner pair` first.\n');
    process.exit(2);
  }

  let backoffMs = 1000;
  // Reconnect loop. The runner is expected to stay up across machine
  // sleeps, network changes, gateway restarts.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      await connectOnce(creds.gatewayUrl, creds.runnerToken);
      backoffMs = 1000;
    } catch (err) {
      log.warn({ err }, 'connection ended, will retry');
      await sleep(backoffMs);
      backoffMs = Math.min(backoffMs * 2, 30_000);
    }
  }
}

async function connectOnce(gatewayUrl: string, token: string): Promise<void> {
  const ws = new WebSocket(gatewayUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });

  function send(frame: RunnerToGatewayFrame): void {
    ws.send(JSON.stringify(frame));
  }

  await new Promise<void>((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });

  send({
    protocol: RUNNER_PROTOCOL_VERSION,
    type: 'hello',
    runnerVersion: VERSION,
    platform: `${os.platform()}-${os.arch()}`,
    capabilities: ['agent:claude', 'agent:codex'],
  });

  const heartbeat = setInterval(() => {
    send({
      protocol: RUNNER_PROTOCOL_VERSION,
      type: 'heartbeat',
      load: {
        cpu: Number(os.loadavg()[0]?.toFixed(2) ?? 0),
        mem: 1 - os.freemem() / os.totalmem(),
      },
    });
  }, 15_000);
  heartbeat.unref?.();

  ws.on('message', async (raw) => {
    try {
      const frame = parseGatewayFrame(raw.toString());
      switch (frame.type) {
        case 'welcome':
          log.info({ runnerId: frame.runnerId }, 'welcomed by gateway');
          break;
        case 'ping':
          // gateway-originated keepalive — heartbeat reply suffices
          break;
        case 'job.start':
          await handleJobStart(frame, send);
          break;
        case 'job.cancel':
          log.warn({ jobId: frame.jobId }, 'job cancel TODO');
          break;
        case 'revoke':
          log.error({ reason: frame.reason }, 'runner revoked by cloud');
          ws.close(1000, 'revoked');
          break;
      }
    } catch (err) {
      log.warn({ err }, 'failed to handle frame');
    }
  });

  await new Promise<void>((resolve) => {
    ws.once('close', () => {
      clearInterval(heartbeat);
      resolve();
    });
  });
}

/**
 * Job execution stub. v0.1.0 acknowledges and returns a synthetic
 * success; the real implementation will:
 *
 *   1. Sync project files from `frame.projectSnapshotUrl` if etag
 *      changed.
 *   2. Spawn the agent CLI (`claude`, `codex`, `pi`, ...) under
 *      ~/.od-runner/projects/<wsId>/<projectId>/.
 *   3. Stream stdout/stderr to job.event frames.
 *   4. Upload produced files to `frame.uploadSlots` URLs.
 *   5. Send job.end.
 *
 * Lifted-and-shifted from apps/daemon/src/agents.ts.
 */
async function handleJobStart(
  frame: GatewayJobStartFrame,
  send: (f: RunnerToGatewayFrame) => void,
): Promise<void> {
  send({
    protocol: RUNNER_PROTOCOL_VERSION,
    type: 'job.ack',
    jobId: frame.jobId,
    accepted: true,
  });
  send({
    protocol: RUNNER_PROTOCOL_VERSION,
    type: 'job.event',
    jobId: frame.jobId,
    event: { kind: 'started' },
  });
  send({
    protocol: RUNNER_PROTOCOL_VERSION,
    type: 'job.event',
    jobId: frame.jobId,
    event: { kind: 'chunk', delta: '[runner skeleton — agent spawn not implemented]' },
  });
  send({
    protocol: RUNNER_PROTOCOL_VERSION,
    type: 'job.end',
    jobId: frame.jobId,
    status: 'succeeded',
    producedFiles: [],
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
