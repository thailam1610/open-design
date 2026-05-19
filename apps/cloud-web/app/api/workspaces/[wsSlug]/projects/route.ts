import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@open-design/cloud-db';
import { z } from 'zod';
import { requireTenant, toErrorResponse } from '@/src/tenant';
import { env } from '@/src/env';
import type { ProjectDto } from '@open-design/cloud-contracts';
import {
  asProjectId,
  asUserId,
  asWorkspaceId,
} from '@open-design/cloud-contracts';

interface Params {
  wsSlug: string;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<Params> },
): Promise<Response> {
  try {
    const { wsSlug } = await params;
    const ctx = await requireTenant({ workspaceSlug: wsSlug });
    const db = getDb({ databaseUrl: env().DATABASE_URL, edge: true });
    const rows = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.workspaceId, ctx.workspaceId))
      .orderBy(schema.projects.updatedAt);
    const items: ProjectDto[] = rows.map((r) => ({
      id: asProjectId(r.id),
      workspaceId: asWorkspaceId(r.workspaceId),
      name: r.name,
      skillId: r.skillId,
      designSystemId: r.designSystemId,
      metadata: r.metadata as ProjectDto['metadata'],
      createdByUserId: asUserId(r.createdByUserId),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
    return NextResponse.json({ items });
  } catch (err) {
    const r = toErrorResponse(err);
    return NextResponse.json(r.body, { status: r.status });
  }
}

const createSchema = z.object({
  name: z.string().min(1).max(120),
  skillId: z.string().nullish(),
  designSystemId: z.string().nullish(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<Params> },
): Promise<Response> {
  try {
    const { wsSlug } = await params;
    const ctx = await requireTenant({
      workspaceSlug: wsSlug,
      minRole: 'member',
    });
    const body = createSchema.parse(await req.json());
    const db = getDb({ databaseUrl: env().DATABASE_URL, edge: false });
    const ins = await db
      .insert(schema.projects)
      .values({
        workspaceId: ctx.workspaceId,
        name: body.name,
        skillId: body.skillId ?? null,
        designSystemId: body.designSystemId ?? null,
        createdByUserId: ctx.session.user.id,
      })
      .returning();
    const row = ins[0]!;
    const dto: ProjectDto = {
      id: asProjectId(row.id),
      workspaceId: asWorkspaceId(row.workspaceId),
      name: row.name,
      skillId: row.skillId,
      designSystemId: row.designSystemId,
      metadata: row.metadata as ProjectDto['metadata'],
      createdByUserId: asUserId(row.createdByUserId),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
    return NextResponse.json(dto, { status: 201 });
  } catch (err) {
    const r = toErrorResponse(err);
    return NextResponse.json(r.body, { status: r.status });
  }
}
