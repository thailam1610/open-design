import Link from 'next/link';
import { loadSession } from '@/src/auth';

export default async function HomePage() {
  const session = await loadSession();
  return (
    <main style={{ padding: 32 }}>
      <h1>Open Design Cloud</h1>
      <p>Team-mode of Open Design with SSO.</p>
      {session ? (
        <p>
          Signed in as <strong>{session.user.email}</strong>.{' '}
          <Link href="/dashboard">Go to dashboard</Link>
        </p>
      ) : (
        <p>
          <Link href="/login">Sign in</Link>
        </p>
      )}
    </main>
  );
}
