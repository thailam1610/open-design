import { redirect, notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@open-design/cloud-db';
import { loadSession } from '@/src/auth';
import { env } from '@/src/env';

interface Params {
  wsSlug: string;
}

export default async function RunnersPage({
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
  const runners = await db
    .select()
    .from(schema.runners)
    .where(eq(schema.runners.workspaceId, membership.workspaceId))
    .orderBy(schema.runners.createdAt);

  return (
    <main style={{ padding: 32 }}>
      <h1>Runners</h1>
      <p>
        Install <code>@open-design/cloud-runner</code> on a machine you
        control and run <code>od-runner pair</code> to add it here.
      </p>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Status</th>
            <th>Online</th>
            <th>Last heartbeat</th>
          </tr>
        </thead>
        <tbody>
          {runners.map((r) => (
            <tr key={r.id}>
              <td>{r.name}</td>
              <td>{r.status}</td>
              <td>{r.online ? 'yes' : 'no'}</td>
              <td>{r.lastHeartbeatAt?.toISOString() ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
