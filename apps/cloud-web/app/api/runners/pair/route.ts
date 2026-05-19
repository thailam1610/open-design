import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@open-design/cloud-db';
import {
  asWorkspaceId,
  type CreatePairingCodeResponse,
  type PollPairingRequest,
  type PollPairingResponse,
  type ConfirmPairingRequest,
  type RunnerDto,
  type RunnerId,
} from '@open-design/cloud-contracts';
import { z } from 'zod';
import { requireTenant, toErrorResponse } from '@/src/tenant';
import { env } from '@/src/env';
import { issueRunnerToken } from '@/src/runner-token';
import { createHash, randomBytes } from 'node:crypto';

const PAIR_TTL_SECONDS = 600;
const POLL_INTERVAL_SECONDS = 3;

const codeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randomCode(len: number): string {
  const out: string[] = [];
  const buf = randomBytes(len);
  for (let i = 0; i < len; i++) {
    out.push(codeAlphabet[buf[i]! % codeAlphabet.length]!);
  }
  return out.join('');
}

function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

/**
 * POST /api/runners/pair
 *
 * Two roles:
 *
 *   • Runner CLI calls this (no auth required, rate-limited) to issue a
 *     fresh device code. The CLI prints the verification URI for the
 *     user to open in a browser.
 *
 *   • The browser then hits /api/runners/pair/confirm (auth required) to
 *     bind the code to a workspace, and the CLI polls back here.
 */
export async function POST(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const intent = url.searchParams.get('intent') ?? 'create';
  try {
    if (intent === 'create') return await handleCreate();
    if (intent === 'poll') return await handlePoll(req);
    if (intent === 'confirm') return await handleConfirm(req);
    return NextResponse.json(
      { error: { code: 'validation_failed', message: 'unknown intent' } },
      { status: 400 },
    );
  } catch (err) {
    const r = toErrorResponse(err);
    return NextResponse.json(r.body, { status: r.status });
  }
}

async function handleCreate(): Promise<Response> {
  const db = getDb({ databaseUrl: env().DATABASE_URL, edge: false });
  const deviceCode = randomBytes(32).toString('hex');
  const userCode = `${randomCode(4)}-${randomCode(4)}`;
  const expiresAt = new Date(Date.now() + PAIR_TTL_SECONDS * 1000);
  await db.insert(schema.runnerPairingCodes).values({
    code: deviceCode.slice(0, 16),
    userCode,
    expiresAt,
  });
  // We persist a deterministic short key (first 16 chars) so the lookup
  // by `userCode` finds the same row. The full device code is what the
  // CLI keeps in memory; only its prefix is stored.
  const body: CreatePairingCodeResponse = {
    deviceCode,
    userCode,
    verificationUri: `${env().NEXTAUTH_URL}/runners/pair?code=${userCode}`,
    expiresAt: expiresAt.toISOString(),
    interval: POLL_INTERVAL_SECONDS,
  };
  return NextResponse.json(body, { status: 201 });
}

const pollSchema = z.object({ deviceCode: z.string().min(32) });

async function handlePoll(req: Request): Promise<Response> {
  const payload = pollSchema.parse(
    (await req.json()) as PollPairingRequest,
  );
  const db = getDb({ databaseUrl: env().DATABASE_URL, edge: false });
  const codePrefix = payload.deviceCode.slice(0, 16);
  const rows = await db
    .select()
    .from(schema.runnerPairingCodes)
    .where(eq(schema.runnerPairingCodes.code, codePrefix))
    .limit(1);
  const row = rows[0];
  if (!row) {
    return NextResponse.json({ status: 'expired' } satisfies PollPairingResponse);
  }
  if (row.expiresAt.getTime() < Date.now()) {
    return NextResponse.json({ status: 'expired' } satisfies PollPairingResponse);
  }
  if (!row.consumedAt || !row.consumedRunnerId) {
    return NextResponse.json({ status: 'pending' } satisfies PollPairingResponse);
  }
  // Authorized: build the response.
  const runnerRows = await db
    .select()
    .from(schema.runners)
    .where(eq(schema.runners.id, row.consumedRunnerId))
    .limit(1);
  const runner = runnerRows[0];
  if (!runner) {
    return NextResponse.json({ status: 'expired' } satisfies PollPairingResponse);
  }
  const token = await issueRunnerToken({
    runnerId: runner.id as RunnerId,
    workspaceId: asWorkspaceId(runner.workspaceId),
  });
  // Replace the on-disk token hash with this one — pairing rotates.
  await db
    .update(schema.runners)
    .set({ tokenHash: sha256(token) })
    .where(eq(schema.runners.id, runner.id));

  const dto: RunnerDto = {
    id: runner.id as RunnerId,
    workspaceId: asWorkspaceId(runner.workspaceId),
    name: runner.name,
    status: runner.status,
    online: runner.online,
    version: runner.version,
    platform: runner.platform,
    pairedByUserId: (runner.pairedByUserId as RunnerDto['pairedByUserId']) ?? null,
    lastHeartbeatAt: runner.lastHeartbeatAt?.toISOString() ?? null,
    createdAt: runner.createdAt.toISOString(),
  };

  return NextResponse.json({
    status: 'authorized',
    runner: dto,
    runnerToken: token,
    gatewayUrl: env().CLOUD_GATEWAY_PUBLIC_URL,
  } satisfies PollPairingResponse);
}

const confirmSchema = z.object({
  userCode: z.string().min(4),
  workspaceId: z.string().uuid(),
  runnerName: z.string().min(1).max(64),
});

async function handleConfirm(req: Request): Promise<Response> {
  const body = confirmSchema.parse(
    (await req.json()) as ConfirmPairingRequest,
  );
  const ctx = await requireTenant({
    workspaceId: asWorkspaceId(body.workspaceId),
    minRole: 'admin',
  });
  const db = getDb({ databaseUrl: env().DATABASE_URL, edge: false });
  const rows = await db
    .select()
    .from(schema.runnerPairingCodes)
    .where(eq(schema.runnerPairingCodes.userCode, body.userCode))
    .limit(1);
  const row = rows[0];
  if (!row || row.expiresAt.getTime() < Date.now() || row.consumedAt) {
    return NextResponse.json(
      { error: { code: 'not_found', message: 'invalid or expired code' } },
      { status: 404 },
    );
  }
  const runnerInsert = await db
    .insert(schema.runners)
    .values({
      workspaceId: ctx.workspaceId,
      name: body.runnerName,
      tokenHash: 'pending',
      status: 'active',
      pairedByUserId: ctx.session.user.id,
    })
    .returning({ id: schema.runners.id });
  const runnerId = runnerInsert[0]!.id;
  await db
    .update(schema.runnerPairingCodes)
    .set({
      workspaceId: ctx.workspaceId,
      consumedRunnerId: runnerId,
      consumedAt: new Date(),
    })
    .where(eq(schema.runnerPairingCodes.id, row.id));
  return NextResponse.json({ ok: true });
}
