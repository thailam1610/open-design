import { jwtVerify } from 'jose';
import type { RunnerId, WorkspaceId } from '@open-design/cloud-contracts';
import { env } from './env';

export interface RunnerClaims {
  runnerId: RunnerId;
  workspaceId: WorkspaceId;
}

export async function verifyRunnerJwt(token: string): Promise<RunnerClaims> {
  const { payload } = await jwtVerify(
    token,
    new TextEncoder().encode(env().RUNNER_JWT_SECRET),
    {
      issuer: 'open-design-cloud',
      audience: 'open-design-gateway',
    },
  );
  if (
    typeof payload['runnerId'] !== 'string' ||
    typeof payload['workspaceId'] !== 'string'
  ) {
    throw new Error('missing claims');
  }
  return {
    runnerId: payload['runnerId'] as RunnerId,
    workspaceId: payload['workspaceId'] as WorkspaceId,
  };
}
