#!/usr/bin/env node
import { runPair } from './pair';
import { runServe } from './run';
import { clearCredentials, credentialsLocation, readCredentials } from './credentials';

async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  switch (cmd) {
    case 'pair':
      return await cmdPair(rest);
    case 'run':
    case 'serve':
      await runServe();
      return 0;
    case 'status':
      return await cmdStatus();
    case 'logout':
      await clearCredentials();
      process.stdout.write('Credentials removed.\n');
      return 0;
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      printUsage();
      return 0;
    default:
      process.stderr.write(`unknown command: ${cmd}\n`);
      printUsage();
      return 64;
  }
}

function printUsage(): void {
  process.stdout.write(
    [
      'od-runner — self-hosted runner for Open Design Cloud',
      '',
      'Commands:',
      '  pair [--cloud <url>]   Pair this machine with a workspace.',
      '  run                    Connect to the gateway and serve jobs.',
      '  status                 Show local credentials.',
      '  logout                 Forget local credentials.',
      '',
      'Default --cloud is https://opendesign.cloud (override with OD_CLOUD_URL).',
      '',
    ].join('\n'),
  );
}

async function cmdPair(args: string[]): Promise<number> {
  let cloud = process.env['OD_CLOUD_URL'] ?? 'https://opendesign.cloud';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--cloud' && args[i + 1]) {
      cloud = args[i + 1]!;
      i++;
    }
  }
  await runPair({ cloudUrl: cloud });
  return 0;
}

async function cmdStatus(): Promise<number> {
  const c = await readCredentials();
  if (!c) {
    process.stdout.write('not paired.\n');
    return 1;
  }
  process.stdout.write(
    [
      `paired at:   ${c.pairedAt}`,
      `runner id:   ${c.runnerId}`,
      `workspace:   ${c.workspaceId}`,
      `gateway:     ${c.gatewayUrl}`,
      `cloud:       ${c.cloudUrl}`,
      `credentials: ${credentialsLocation()}`,
      '',
    ].join('\n'),
  );
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    process.stderr.write(`${err?.stack ?? err}\n`);
    process.exit(1);
  },
);
