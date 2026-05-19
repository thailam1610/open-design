import { signIn } from '@/src/auth';
import { env } from '@/src/env';

export default function LoginPage() {
  async function action() {
    'use server';
    await signIn('oidc', { redirectTo: '/dashboard' });
  }
  return (
    <main style={{ padding: 32, maxWidth: 480 }}>
      <h1>Sign in</h1>
      <p>
        Authenticate via your organization&apos;s identity provider.
      </p>
      <form action={action}>
        <button type="submit">Continue with {env().AUTH_OIDC_NAME}</button>
      </form>
    </main>
  );
}
