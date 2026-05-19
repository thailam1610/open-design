/**
 * Centralised environment access. Read once at module load and fail
 * loudly on missing required values. Tests can override by importing
 * `__overrideEnvForTests`.
 */

interface RequiredEnv {
  DATABASE_URL: string;
  AUTH_SECRET: string;
  AUTH_OIDC_ISSUER_URL: string;
  AUTH_OIDC_CLIENT_ID: string;
  AUTH_OIDC_CLIENT_SECRET: string;
  CLOUD_GATEWAY_PUBLIC_URL: string;
  RUNNER_JWT_SECRET: string;
  STORAGE_ENDPOINT: string;
  STORAGE_REGION: string;
  STORAGE_BUCKET: string;
  STORAGE_ACCESS_KEY_ID: string;
  STORAGE_SECRET_ACCESS_KEY: string;
}

interface OptionalEnv {
  AUTH_OIDC_SCOPES: string;
  AUTH_OIDC_NAME: string;
  NEXTAUTH_URL: string;
}

export type AppEnv = RequiredEnv & OptionalEnv;

let cached: AppEnv | null = null;

const REQUIRED_KEYS: Array<keyof RequiredEnv> = [
  'DATABASE_URL',
  'AUTH_SECRET',
  'AUTH_OIDC_ISSUER_URL',
  'AUTH_OIDC_CLIENT_ID',
  'AUTH_OIDC_CLIENT_SECRET',
  'CLOUD_GATEWAY_PUBLIC_URL',
  'RUNNER_JWT_SECRET',
  'STORAGE_ENDPOINT',
  'STORAGE_REGION',
  'STORAGE_BUCKET',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
];

export function env(): AppEnv {
  if (cached) return cached;
  const missing: string[] = [];
  const out: Partial<AppEnv> = {};
  for (const key of REQUIRED_KEYS) {
    const v = process.env[key];
    if (!v) missing.push(key);
    else out[key] = v;
  }
  if (missing.length && process.env.NODE_ENV !== 'test') {
    throw new Error(
      `cloud-web: missing required env vars: ${missing.join(', ')}`,
    );
  }
  out.AUTH_OIDC_SCOPES = process.env.AUTH_OIDC_SCOPES ?? 'openid email profile';
  out.AUTH_OIDC_NAME = process.env.AUTH_OIDC_NAME ?? 'SSO';
  out.NEXTAUTH_URL = process.env.NEXTAUTH_URL ?? 'http://localhost:3000';
  cached = out as AppEnv;
  return cached;
}

export function __overrideEnvForTests(values: Partial<AppEnv>): void {
  cached = { ...(cached ?? ({} as AppEnv)), ...values } as AppEnv;
}
