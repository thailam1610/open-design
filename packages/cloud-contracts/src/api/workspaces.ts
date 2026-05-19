import type { Iso8601 } from '../common';
import type { Role } from '../auth';
import type { UserId, WorkspaceId } from '../ids';

export interface WorkspaceDto {
  id: WorkspaceId;
  slug: string;
  name: string;
  ssoDomain: string | null;
  createdAt: Iso8601;
  storageBytes: number;
  storageQuotaBytes: number;
}

export interface CreateWorkspaceRequest {
  slug: string;
  name: string;
  ssoDomain?: string | null;
}

export interface UpdateWorkspaceRequest {
  name?: string;
  ssoDomain?: string | null;
}

export interface WorkspaceMemberDto {
  userId: UserId;
  email: string;
  name: string | null;
  image: string | null;
  role: Role;
  joinedAt: Iso8601;
}

export interface InviteDto {
  id: string;
  email: string;
  role: Role;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invitedBy: { userId: UserId; email: string };
  expiresAt: Iso8601;
  createdAt: Iso8601;
}

export interface InviteRequest {
  email: string;
  role: Role;
}
