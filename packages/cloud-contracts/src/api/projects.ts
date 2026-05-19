import type { Iso8601, JsonValue } from '../common';
import type { ProjectId, UserId, WorkspaceId } from '../ids';

export interface ProjectDto {
  id: ProjectId;
  workspaceId: WorkspaceId;
  name: string;
  skillId: string | null;
  designSystemId: string | null;
  metadata: JsonValue | null;
  createdByUserId: UserId;
  createdAt: Iso8601;
  updatedAt: Iso8601;
}

export interface CreateProjectRequest {
  name: string;
  skillId?: string | null;
  designSystemId?: string | null;
  metadata?: JsonValue | null;
}

export interface UpdateProjectRequest {
  name?: string;
  skillId?: string | null;
  designSystemId?: string | null;
  metadata?: JsonValue | null;
}
