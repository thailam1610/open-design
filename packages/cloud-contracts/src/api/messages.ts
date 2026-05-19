import type { Iso8601, JsonValue } from '../common';
import type {
  ConversationId,
  MessageId,
  RunnerJobId,
  WorkspaceId,
} from '../ids';

export type MessageRole = 'user' | 'assistant' | 'system' | 'tool';

export interface MessageAttachment {
  storageKey: string;
  name: string;
  contentType: string;
  sizeBytes: number;
}

export interface ProducedFile {
  storageKey: string;
  path: string;
  contentType?: string;
  sizeBytes?: number;
  sha256?: string;
}

export interface MessageDto {
  id: MessageId;
  workspaceId: WorkspaceId;
  conversationId: ConversationId;
  role: MessageRole;
  content: string;
  agentId: string | null;
  agentName: string | null;
  attachments: MessageAttachment[];
  producedFiles: ProducedFile[];
  events: JsonValue[];
  position: number;
  startedAt: Iso8601 | null;
  endedAt: Iso8601 | null;
  createdAt: Iso8601;
}

export interface SendMessageRequest {
  content: string;
  agentId?: string;
  attachments?: MessageAttachment[];
}

export interface SendMessageResponse {
  message: MessageDto;
  jobId: RunnerJobId;
}
