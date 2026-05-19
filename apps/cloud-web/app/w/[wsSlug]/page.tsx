import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@open-design/cloud-db';
import { loadSession } from '@/src/auth';
import { env } from '@/src/env';

interface Params {
  wsSlug: string;
}

export default async function WorkspaceHome({
  params,
}: {
  params: Promise<Params>;
}) {
  const { wsSlug } = await params;
  const session = await loadSession();
  if (!session) redirect('/login');
  const membership = session.memberships.find((m) => m.workspaceSlug === wsSlug);
  if (!membership) notFound();

  const db = getDb({ databaseUrl: env().DATABASE_URL, edge: true });
  const projects = await db
    .select()
    .from(schema.projects)
    .where(
      and(
        eq(schema.projects.workspaceId, membership.workspaceId),
      ),
    )
    .orderBy(schema.projects.updatedAt)
    .limit(50);

  return (
    <main style={{ padding: 32 }}>
      <h1>{membership.workspaceName}</h1>
      <nav>
        <Link href={`/w/${wsSlug}/runners`}>Runners</Link> ·{' '}
        <Link href={`/w/${wsSlug}/members`}>Members</Link>
      </nav>
      <h2>Projects</h2>
      {projects.length === 0 && <p>No projects yet.</p>}
      <ul>
        {projects.map((p) => (
          <li key={p.id}>
            <Link href={`/w/${wsSlug}/p/${p.id}`}>{p.name}</Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
