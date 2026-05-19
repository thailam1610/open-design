import type { Iso8601 } from './common';
import type { UserId, WorkspaceId } from './ids';

export type Role = 'owner' | 'admin' | 'member' | 'viewer';

export interface SessionUser {
  id: UserId;
  email: string;
  name: string | null;
  image: string | null;
}

export interface WorkspaceMembership {
  workspaceId: WorkspaceId;
  workspaceSlug: string;
  workspaceName: string;
  role: Role;
}

export interface SessionPayload {
  user: SessionUser;
  memberships: WorkspaceMembership[];
  activeWorkspaceId: WorkspaceId | null;
  expiresAt: Iso8601;
}

export const ROLE_RANK: Record<Role, number> = {
  owner: 4,
  admin: 3,
  member: 2,
  viewer: 1,
};

export function roleAtLeast(actual: Role, required: Role): boolean {
  return ROLE_RANK[actual] >= ROLE_RANK[required];
}
