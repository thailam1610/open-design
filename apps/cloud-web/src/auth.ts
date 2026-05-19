import NextAuth, { type NextAuthConfig } from 'next-auth';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@open-design/cloud-db';
import {
  asUserId,
  asWorkspaceId,
  type SessionPayload,
  type WorkspaceMembership,
} from '@open-design/cloud-contracts';
import { env } from './env';

/**
 * Auth.js v5 configuration. Single Generic OIDC provider whose discovery
 * URL is read from env at boot. To enable a different IdP the operator
 * sets AUTH_OIDC_* and redeploys — no code change required.
 *
 * Session strategy is JWT-only here so that Vercel's edge can issue
 * cookies without a Postgres round-trip. Membership claims are NOT
 * trusted from the JWT — every protected handler re-derives them via
 * `loadSession(req)` against the DB.
 */
const config: NextAuthConfig = {
  trustHost: true,
  secret: env().AUTH_SECRET,
  session: { strategy: 'jwt' },
  providers: [
    {
      id: 'oidc',
      name: env().AUTH_OIDC_NAME,
      type: 'oidc',
      issuer: env().AUTH_OIDC_ISSUER_URL,
      clientId: env().AUTH_OIDC_CLIENT_ID,
      clientSecret: env().AUTH_OIDC_CLIENT_SECRET,
      authorization: { params: { scope: env().AUTH_OIDC_SCOPES } },
      checks: ['pkce', 'state'],
      // Map IdP claims onto our user shape. `sub` is the stable subject.
      profile(profile) {
        return {
          id: String(profile['sub'] ?? ''),
          email: String(profile['email'] ?? ''),
          name: (profile['name'] as string | undefined) ?? null,
          image: (profile['picture'] as string | undefined) ?? null,
        };
      },
    },
  ],
  callbacks: {
    /**
     * On sign-in we upsert the user + account rows. The token gets
     * `userId` so downstream handlers can resolve memberships without
     * decoding the IdP id_token a second time.
     */
    async signIn({ user, account }) {
      if (!account || !user?.email) return false;
      const db = getDb({ databaseUrl: env().DATABASE_URL, edge: false });
      await db.transaction(async (tx) => {
        const existing = await tx
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.email, user.email!))
          .limit(1);
        let userId = existing[0]?.id;
        if (!userId) {
          const inserted = await tx
            .insert(schema.users)
            .values({
              email: user.email!,
              name: user.name ?? null,
              image: user.image ?? null,
            })
            .returning({ id: schema.users.id });
          userId = inserted[0]!.id;
        }
        await tx
          .insert(schema.accounts)
          .values({
            userId,
            provider: account.provider,
            providerAccountId: account.providerAccountId,
            issuerUrl: env().AUTH_OIDC_ISSUER_URL,
          })
          .onConflictDoNothing({
            target: [
              schema.accounts.provider,
              schema.accounts.providerAccountId,
            ],
          });
      });
      return true;
    },
    async jwt({ token, user }) {
      if (user?.email) token['email'] = user.email;
      return token;
    },
    async session({ session, token }) {
      if (token['email']) session.user!.email = token['email'] as string;
      return session;
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
};

export const { handlers, signIn, signOut, auth } = NextAuth(config);

/**
 * Server-side session resolver. Always re-reads memberships from the DB
 * so revoked access takes effect immediately.
 */
export async function loadSession(): Promise<SessionPayload | null> {
  const s = await auth();
  if (!s?.user?.email) return null;
  const db = getDb({ databaseUrl: env().DATABASE_URL, edge: true });
  const userRows = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, s.user.email))
    .limit(1);
  const user = userRows[0];
  if (!user) return null;

  const rows = await db
    .select({
      workspaceId: schema.workspaces.id,
      slug: schema.workspaces.slug,
      name: schema.workspaces.name,
      role: schema.memberships.role,
    })
    .from(schema.memberships)
    .innerJoin(
      schema.workspaces,
      eq(schema.memberships.workspaceId, schema.workspaces.id),
    )
    .where(eq(schema.memberships.userId, user.id));

  const memberships: WorkspaceMembership[] = rows.map((r) => ({
    workspaceId: asWorkspaceId(r.workspaceId),
    workspaceSlug: r.slug,
    workspaceName: r.name,
    role: r.role,
  }));

  return {
    user: {
      id: asUserId(user.id),
      email: user.email,
      name: user.name,
      image: user.image,
    },
    memberships,
    activeWorkspaceId: memberships[0]?.workspaceId ?? null,
    expiresAt: s.expires,
  };
}
