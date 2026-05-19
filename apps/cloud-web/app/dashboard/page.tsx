import { redirect } from 'next/navigation';
import Link from 'next/link';
import { loadSession } from '@/src/auth';

export default async function DashboardPage() {
  const session = await loadSession();
  if (!session) redirect('/login');

  if (session.memberships.length === 0) {
    redirect('/onboarding/workspace');
  }

  return (
    <main style={{ padding: 32 }}>
      <h1>Workspaces</h1>
      <ul>
        {session.memberships.map((m) => (
          <li key={m.workspaceId}>
            <Link href={`/w/${m.workspaceSlug}`}>
              {m.workspaceName}
            </Link>{' '}
            <small>({m.role})</small>
          </li>
        ))}
      </ul>
      <p>
        <Link href="/onboarding/workspace">+ Create workspace</Link>
      </p>
    </main>
  );
}
