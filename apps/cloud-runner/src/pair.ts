import { request } from 'undici';
import os from 'node:os';
import type {
  CreatePairingCodeResponse,
  PollPairingResponse,
} from '@open-design/cloud-contracts';
import { writeCredentials } from './credentials';

interface PairOptions {
  cloudUrl: string;
}

export async function runPair(opts: PairOptions): Promise<void> {
  const base = opts.cloudUrl.replace(/\/$/, '');

  // 1. Request a device code.
  const createRes = await request(`${base}/api/runners/pair?intent=create`, {
    method: 'POST',
  });
  if (createRes.statusCode >= 400) {
    throw new Error(
      `failed to start pairing (${createRes.statusCode}): ${await createRes.body.text()}`,
    );
  }
  const code = (await createRes.body.json()) as CreatePairingCodeResponse;

  process.stdout.write(
    [
      '',
      'Open this URL in a browser, sign in, pick a workspace, and confirm:',
      '',
      `    ${code.verificationUri}`,
      '',
      `User code: ${code.userCode}`,
      '',
      `Waiting (expires ${code.expiresAt})...`,
      '',
    ].join('\n'),
  );

  // 2. Poll until authorized.
  const intervalMs = code.interval * 1000;
  const deadline = new Date(code.expiresAt).getTime();
  while (Date.now() < deadline) {
    await sleep(intervalMs);
    const pollRes = await request(`${base}/api/runners/pair?intent=poll`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceCode: code.deviceCode }),
    });
    if (pollRes.statusCode >= 400) {
      throw new Error(`poll failed (${pollRes.statusCode})`);
    }
    const r = (await pollRes.body.json()) as PollPairingResponse;
    if (r.status === 'pending') continue;
    if (r.status === 'expired' || r.status === 'denied') {
      throw new Error(`pairing ${r.status}`);
    }
    // authorized
    await writeCredentials({
      runnerId: r.runner.id,
      workspaceId: r.runner.workspaceId,
      runnerToken: r.runnerToken,
      gatewayUrl: r.gatewayUrl,
      cloudUrl: base,
      pairedAt: new Date().toISOString(),
    });
    process.stdout.write(
      `\nPaired as "${r.runner.name}" on ${os.hostname()}.\nRun \`od-runner run\` to start serving jobs.\n`,
    );
    return;
  }
  throw new Error('pairing timed out');
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
