import { and, eq } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { getDb, schema } from '@open-design/cloud-db';
import {
  asWorkspaceId,
  roleAtLeast,
  type Role,
  type SessionPayload,
  type WorkspaceId,
} from '@open-design/cloud-contracts';
import { env } from './env';
import { loadSession } from './auth';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code:
      | 'unauthenticated'
      | 'forbidden'
      | 'not_found'
      | 'workspace_required'
      | 'validation_failed',
    message: string,
  ) {
    super(message);
  }
}

export interface TenantContext {
  session: SessionPayload;
  workspaceId: WorkspaceId;
  role: Role;
}

/**
 * Resolve session, ensure the user is a member of the requested
 * workspace, and (optionally) require a minimum role. Use as the first
 * line of every workspace-scoped route handler.
 *
 *   const ctx = await requireTenant(req, { workspaceSlug, minRole: 'member' });
 *
 * The returned `ctx` is the only thing handlers should trust for
 * authorization. Never read workspaceId from the body.
 */
export async function requireTenant(opts: {
  workspaceSlug?: string;
  workspaceId?: WorkspaceId;
  minRole?: Role;
}): Promise<TenantContext> {
  const session = await loadSession();
  if (!session) {
    throw new HttpError(401, 'unauthenticated', 'sign in required');
  }
  let wsId = opts.workspaceId ?? null;
  if (!wsId && opts.workspaceSlug) {
    const db = getDb({ databaseUrl: env().DATABASE_URL, edge: true });
    const rows = await db
      .select({ id: schema.workspaces.id })
      .from(schema.workspaces)
      .where(eq(schema.workspaces.slug, opts.workspaceSlug))
      .limit(1);
    if (!rows[0]) {
      throw new HttpError(404, 'not_found', 'workspace not found');
    }
    wsId = asWorkspaceId(rows[0].id);
  }
  if (!wsId) {
    throw new HttpError(400, 'workspace_required', 'workspace required');
  }
  const membership = session.memberships.find((m) => m.workspaceId === wsId);
  if (!membership) {
    throw new HttpError(403, 'forbidden', 'not a member of this workspace');
  }
  if (opts.minRole && !roleAtLeast(membership.role, opts.minRole)) {
    throw new HttpError(403, 'forbidden', 'insufficient role');
  }
  return { session, workspaceId: wsId, role: membership.role };
}

/**
 * Run `fn` inside a transaction with the RLS GUCs set so policies fire
 * on every statement. Even if `fn` forgets a `WHERE workspace_id = …`
 * filter, RLS prevents cross-tenant leakage.
 *
 * The transaction parameter is intentionally typed as `unknown` here;
 * call sites narrow with their own Drizzle import to avoid leaking
 * private types from `@open-design/cloud-db`.
 */
export async function withTenantTx<T>(
  ctx: TenantContext,
  fn: (tx: unknown) => Promise<T>,
): Promise<T> {
  const db = getDb({ databaseUrl: env().DATABASE_URL, edge: false });
  // The HTTP edge driver does not support BEGIN/COMMIT; gate this to
  // the Node pool client. Edge handlers should call requireTenant only.
  const txnable = db as unknown as {
    transaction: <R>(cb: (tx: unknown) => Promise<R>) => Promise<R>;
  };
  return txnable.transaction(async (tx) => {
    const exec = (tx as { execute: (q: unknown) => Promise<unknown> }).execute;
    await exec(sql`SET LOCAL app.current_workspace = ${ctx.workspaceId}`);
    await exec(sql`SET LOCAL app.current_user = ${ctx.session.user.id}`);
    return fn(tx);
  });
}

/**
 * Convert a thrown HttpError (or unknown) into a JSON response shape
 * matching the cloud-contracts `ApiError` envelope.
 */
export function toErrorResponse(err: unknown): {
  status: number;
  body: { error: { code: string; message: string } };
} {
  if (err instanceof HttpError) {
    return {
      status: err.status,
      body: { error: { code: err.code, message: err.message } },
    };
  }
  // eslint-disable-next-line no-console
  console.error('unhandled error', err);
  return {
    status: 500,
    body: { error: { code: 'internal_error', message: 'internal error' } },
  };
}

export function ensureRole(
  ctx: TenantContext,
  minRole: Role,
): void {
  if (!roleAtLeast(ctx.role, minRole)) {
    throw new HttpError(403, 'forbidden', `requires ${minRole}`);
  }
}
