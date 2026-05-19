import { SignJWT, jwtVerify } from 'jose';
import type {
  RunnerId,
  WorkspaceId,
} from '@open-design/cloud-contracts';
import { env } from './env';

const ISSUER = 'open-design-cloud';
const AUDIENCE = 'open-design-gateway';

interface RunnerJwtClaims {
  runnerId: RunnerId;
  workspaceId: WorkspaceId;
}

function key(): Uint8Array {
  return new TextEncoder().encode(env().RUNNER_JWT_SECRET);
}

/**
 * Issue a long-lived but rotatable JWT for a paired runner. The cloud
 * persists only the SHA-256 of the token; this string is shown to the
 * runner once at pairing time. To revoke, delete the row.
 */
export async function issueRunnerToken(claims: RunnerJwtClaims): Promise<string> {
  return await new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(claims.runnerId)
    .setIssuedAt()
    .sign(key());
}

export async function verifyRunnerToken(
  token: string,
): Promise<RunnerJwtClaims> {
  const { payload } = await jwtVerify(token, key(), {
    issuer: ISSUER,
    audience: AUDIENCE,
  });
  if (typeof payload['runnerId'] !== 'string' ||
      typeof payload['workspaceId'] !== 'string') {
    throw new Error('runner token missing required claims');
  }
  return {
    runnerId: payload['runnerId'] as RunnerId,
    workspaceId: payload['workspaceId'] as WorkspaceId,
  };
}
