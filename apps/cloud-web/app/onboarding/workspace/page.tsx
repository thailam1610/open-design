import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@open-design/cloud-db';
import { loadSession } from '@/src/auth';
import { env } from '@/src/env';

async function create(formData: FormData) {
  'use server';
  const slug = String(formData.get('slug') ?? '').trim().toLowerCase();
  const name = String(formData.get('name') ?? '').trim();
  if (!/^[a-z0-9][a-z0-9-]{2,62}$/.test(slug)) {
    throw new Error('invalid slug');
  }
  if (!name) throw new Error('name required');

  const session = await loadSession();
  if (!session) redirect('/login');

  const db = getDb({ databaseUrl: env().DATABASE_URL, edge: false });
  await db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: schema.workspaces.id })
      .from(schema.workspaces)
      .where(eq(schema.workspaces.slug, slug))
      .limit(1);
    if (existing[0]) throw new Error('slug taken');
    const ws = await tx
      .insert(schema.workspaces)
      .values({ slug, name })
      .returning({ id: schema.workspaces.id });
    await tx.insert(schema.memberships).values({
      workspaceId: ws[0]!.id,
      userId: session.user.id,
      role: 'owner',
    });
  });
  redirect(`/w/${slug}`);
}

export default async function OnboardingWorkspacePage() {
  const session = await loadSession();
  if (!session) redirect('/login');

  return (
    <main style={{ padding: 32, maxWidth: 480 }}>
      <h1>Create workspace</h1>
      <form action={create}>
        <label>
          Name
          <input name="name" required />
        </label>
        <label>
          Slug
          <input name="slug" required pattern="[a-z0-9][a-z0-9-]{2,62}" />
        </label>
        <button type="submit">Create</button>
      </form>
    </main>
  );
}
