import { NextResponse } from 'next/server';
import { loadSession } from '@/src/auth';

export async function GET(): Promise<Response> {
  const session = await loadSession();
  if (!session) {
    return NextResponse.json(
      { error: { code: 'unauthenticated', message: 'sign in required' } },
      { status: 401 },
    );
  }
  return NextResponse.json(session);
}
