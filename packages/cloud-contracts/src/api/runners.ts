import type { Iso8601 } from '../common';
import type { RunnerId, UserId, WorkspaceId } from '../ids';

export type RunnerStatus = 'pending' | 'active' | 'revoked';

export interface RunnerDto {
  id: RunnerId;
  workspaceId: WorkspaceId;
  name: string;
  status: RunnerStatus;
  online: boolean;
  version: string | null;
  platform: string | null;
  pairedByUserId: UserId | null;
  lastHeartbeatAt: Iso8601 | null;
  createdAt: Iso8601;
}

export interface CreatePairingCodeRequest {
  /** Optional human-facing label. The runner will set its final name on
   *  confirmation, but a hint can be supplied here. */
  hint?: string;
}

export interface CreatePairingCodeResponse {
  userCode: string;
  verificationUri: string;
  /** Opaque, sent by the runner when polling. */
  deviceCode: string;
  expiresAt: Iso8601;
  interval: number;
}

export interface ConfirmPairingRequest {
  userCode: string;
  workspaceId: WorkspaceId;
  runnerName: string;
}

export interface PollPairingRequest {
  deviceCode: string;
}

export type PollPairingResponse =
  | { status: 'pending' }
  | {
      status: 'authorized';
      runner: RunnerDto;
      /** The bearer token to present at the WebSocket gateway. */
      runnerToken: string;
      gatewayUrl: string;
    }
  | { status: 'expired' }
  | { status: 'denied' };

export interface RevokeRunnerRequest {
  runnerId: RunnerId;
}
