import type { JsonValue } from '../common';
import type {
  ConversationId,
  MessageId,
  ProjectId,
  RunnerJobId,
  WorkspaceId,
} from '../ids';
import type { MessageAttachment, ProducedFile } from '../api/messages';

/**
 * Runner ↔ Gateway WebSocket protocol.
 *
 * - All frames are JSON text.
 * - Every frame carries `protocol: 1`. The gateway closes connections
 *   with mismatching protocol using close code 4001.
 * - The connection is authenticated via `Authorization: Bearer <jwt>`
 *   header at handshake time. After that, no message identifies the
 *   runner — the gateway tracks it by socket.
 */
export const RUNNER_PROTOCOL_VERSION = 1 as const;
export type RunnerProtocolVersion = typeof RUNNER_PROTOCOL_VERSION;

export const RUNNER_CLOSE_PROTOCOL_MISMATCH = 4001 as const;
export const RUNNER_CLOSE_AUTH_FAILED = 4002 as const;
export const RUNNER_CLOSE_REPLACED = 4003 as const;
export const RUNNER_CLOSE_REVOKED = 4004 as const;

interface FrameBase {
  protocol: RunnerProtocolVersion;
}

// ---- Runner → Gateway -------------------------------------------

export interface RunnerHelloFrame extends FrameBase {
  type: 'hello';
  runnerVersion: string;
  platform: string;
  capabilities: string[];
}

export interface RunnerHeartbeatFrame extends FrameBase {
  type: 'heartbeat';
  load: { cpu: number; mem: number };
}

export interface RunnerJobAckFrame extends FrameBase {
  type: 'job.ack';
  jobId: RunnerJobId;
  accepted: boolean;
  reason?: string;
}

export interface RunnerJobEventFrame extends FrameBase {
  type: 'job.event';
  jobId: RunnerJobId;
  event:
    | { kind: 'started' }
    | { kind: 'chunk'; delta: string }
    | { kind: 'agent-event'; payload: JsonValue }
    | { kind: 'file'; file: ProducedFile };
}

export interface RunnerJobEndFrame extends FrameBase {
  type: 'job.end';
  jobId: RunnerJobId;
  status: 'succeeded' | 'failed' | 'cancelled';
  error?: string;
  producedFiles: ProducedFile[];
}

export type RunnerToGatewayFrame =
  | RunnerHelloFrame
  | RunnerHeartbeatFrame
  | RunnerJobAckFrame
  | RunnerJobEventFrame
  | RunnerJobEndFrame;

// ---- Gateway → Runner -------------------------------------------

export interface GatewayWelcomeFrame extends FrameBase {
  type: 'welcome';
  runnerId: string;
  workspaceId: WorkspaceId;
  serverTime: string;
}

export interface GatewayPingFrame extends FrameBase {
  type: 'ping';
  nonce: string;
}

export interface GatewayJobStartFrame extends FrameBase {
  type: 'job.start';
  jobId: RunnerJobId;
  workspaceId: WorkspaceId;
  projectId: ProjectId;
  conversationId: ConversationId;
  messageId: MessageId;
  agentId: string;
  prompt: string;
  attachments: MessageAttachment[];
  /** Pre-signed URL to fetch the project file bundle (tar/zip) if the
   *  runner does not already have the latest snapshot. */
  projectSnapshotUrl?: string;
  projectSnapshotEtag?: string;
  /** Pre-signed URLs (one per output slot) the runner can PUT produced
   *  files to. The runner may also request more via the upload signing
   *  endpoint mid-job. */
  uploadSlots: Array<{ uploadUrl: string; storageKey: string }>;
}

export interface GatewayJobCancelFrame extends FrameBase {
  type: 'job.cancel';
  jobId: RunnerJobId;
}

export interface GatewayRevokeFrame extends FrameBase {
  type: 'revoke';
  reason: string;
}

export type GatewayToRunnerFrame =
  | GatewayWelcomeFrame
  | GatewayPingFrame
  | GatewayJobStartFrame
  | GatewayJobCancelFrame
  | GatewayRevokeFrame;

// ---- Discriminated parse helpers --------------------------------

export function parseRunnerFrame(raw: string): RunnerToGatewayFrame {
  const v = JSON.parse(raw) as { protocol?: number; type?: string };
  if (v.protocol !== RUNNER_PROTOCOL_VERSION) {
    throw new Error(`unsupported protocol: ${v.protocol}`);
  }
  if (typeof v.type !== 'string') {
    throw new Error('frame missing type');
  }
  return v as unknown as RunnerToGatewayFrame;
}

export function parseGatewayFrame(raw: string): GatewayToRunnerFrame {
  const v = JSON.parse(raw) as { protocol?: number; type?: string };
  if (v.protocol !== RUNNER_PROTOCOL_VERSION) {
    throw new Error(`unsupported protocol: ${v.protocol}`);
  }
  if (typeof v.type !== 'string') {
    throw new Error('frame missing type');
  }
  return v as unknown as GatewayToRunnerFrame;
}
