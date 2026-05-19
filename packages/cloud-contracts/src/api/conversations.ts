import type { Iso8601 } from '../common';
import type { ConversationId, ProjectId, WorkspaceId } from '../ids';

export interface ConversationDto {
  id: ConversationId;
  workspaceId: WorkspaceId;
  projectId: ProjectId;
  title: string | null;
  createdAt: Iso8601;
  updatedAt: Iso8601;
}

export interface CreateConversationRequest {
  title?: string | null;
}
