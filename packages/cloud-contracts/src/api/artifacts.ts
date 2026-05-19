import type { Iso8601 } from '../common';
import type { ArtifactId, ProjectId, RunnerJobId, WorkspaceId } from '../ids';

export interface ArtifactDto {
  id: ArtifactId;
  workspaceId: WorkspaceId;
  projectId: ProjectId;
  storageKey: string;
  contentType: string | null;
  sizeBytes: number;
  sha256: string | null;
  producedByJobId: RunnerJobId | null;
  createdAt: Iso8601;
}

export interface SignedUploadRequest {
  projectId: ProjectId;
  path: string;
  contentType: string;
  sizeBytes: number;
}

export interface SignedUploadResponse {
  uploadUrl: string;
  storageKey: string;
  expiresAt: Iso8601;
}

export interface SignedDownloadRequest {
  storageKey: string;
}

export interface SignedDownloadResponse {
  downloadUrl: string;
  expiresAt: Iso8601;
}
