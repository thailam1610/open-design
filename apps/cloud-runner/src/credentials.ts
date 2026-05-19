import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export interface RunnerCredentials {
  runnerId: string;
  workspaceId: string;
  runnerToken: string;
  gatewayUrl: string;
  cloudUrl: string;
  pairedAt: string;
}

function credentialsPath(): string {
  const home = process.env['XDG_CONFIG_HOME'] ?? path.join(os.homedir(), '.config');
  return path.join(home, 'od-runner', 'credentials.json');
}

export async function readCredentials(): Promise<RunnerCredentials | null> {
  const file = credentialsPath();
  try {
    const raw = await fs.readFile(file, 'utf8');
    return JSON.parse(raw) as RunnerCredentials;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

export async function writeCredentials(c: RunnerCredentials): Promise<void> {
  const file = credentialsPath();
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await fs.writeFile(file, JSON.stringify(c, null, 2), { mode: 0o600 });
}

export async function clearCredentials(): Promise<void> {
  const file = credentialsPath();
  await fs.rm(file, { force: true });
}

export function credentialsLocation(): string {
  return credentialsPath();
}
