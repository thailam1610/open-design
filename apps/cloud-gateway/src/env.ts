interface GatewayEnv {
  DATABASE_URL: string;
  RUNNER_JWT_SECRET: string;
  PORT: number;
  HEARTBEAT_INTERVAL_MS: number;
  HEARTBEAT_TIMEOUT_MS: number;
}

const REQUIRED = ['DATABASE_URL', 'RUNNER_JWT_SECRET'] as const;

export function env(): GatewayEnv {
  const missing: string[] = [];
  for (const k of REQUIRED) if (!process.env[k]) missing.push(k);
  if (missing.length) {
    throw new Error(`cloud-gateway: missing env: ${missing.join(', ')}`);
  }
  return {
    DATABASE_URL: process.env['DATABASE_URL']!,
    RUNNER_JWT_SECRET: process.env['RUNNER_JWT_SECRET']!,
    PORT: Number(process.env['PORT'] ?? 3001),
    HEARTBEAT_INTERVAL_MS: Number(process.env['HEARTBEAT_INTERVAL_MS'] ?? 15_000),
    HEARTBEAT_TIMEOUT_MS: Number(process.env['HEARTBEAT_TIMEOUT_MS'] ?? 60_000),
  };
}
