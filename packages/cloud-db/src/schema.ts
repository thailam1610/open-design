import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const now = () => sql`now()`;

export const membershipRole = pgEnum('membership_role', [
  'owner',
  'admin',
  'member',
  'viewer',
]);

export const runnerStatus = pgEnum('runner_status', [
  'pending',
  'active',
  'revoked',
]);

export const jobStatus = pgEnum('job_status', [
  'queued',
  'dispatched',
  'running',
  'succeeded',
  'failed',
  'cancelled',
]);

export const inviteStatus = pgEnum('invite_status', [
  'pending',
  'accepted',
  'revoked',
  'expired',
]);

// Identity ----------------------------------------------------------

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 320 }).notNull(),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    name: text('name'),
    image: text('image'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(now()),
  },
  (t) => ({
    emailIdx: uniqueIndex('users_email_idx').on(t.email),
  }),
);

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: varchar('provider', { length: 64 }).notNull(),
    providerAccountId: varchar('provider_account_id', { length: 256 }).notNull(),
    issuerUrl: text('issuer_url'),
    rawProfile: jsonb('raw_profile'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
  },
  (t) => ({
    providerSubIdx: uniqueIndex('accounts_provider_sub_idx').on(
      t.provider,
      t.providerAccountId,
    ),
    userIdx: index('accounts_user_idx').on(t.userId),
  }),
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    userAgent: text('user_agent'),
    ip: varchar('ip', { length: 64 }),
    activeWorkspaceId: uuid('active_workspace_id'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true })
      .notNull()
      .default(now()),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => ({
    tokenHashIdx: uniqueIndex('sessions_token_hash_idx').on(t.tokenHash),
    userIdx: index('sessions_user_idx').on(t.userId),
  }),
);

// Tenancy -----------------------------------------------------------

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: varchar('slug', { length: 64 }).notNull(),
    name: text('name').notNull(),
    ssoDomain: varchar('sso_domain', { length: 253 }),
    storageBytes: bigint('storage_bytes', { mode: 'number' })
      .notNull()
      .default(0),
    storageQuotaBytes: bigint('storage_quota_bytes', { mode: 'number' })
      .notNull()
      .default(10_737_418_240),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(now()),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => ({
    slugIdx: uniqueIndex('workspaces_slug_idx').on(t.slug),
    ssoDomainIdx: index('workspaces_sso_domain_idx').on(t.ssoDomain),
  }),
);

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: membershipRole('role').notNull().default('member'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
  },
  (t) => ({
    uniq: uniqueIndex('memberships_workspace_user_idx').on(
      t.workspaceId,
      t.userId,
    ),
    userIdx: index('memberships_user_idx').on(t.userId),
  }),
);

export const invites = pgTable(
  'invites',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 320 }).notNull(),
    role: membershipRole('role').notNull().default('member'),
    invitedByUserId: uuid('invited_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    status: inviteStatus('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  },
  (t) => ({
    workspaceEmailIdx: index('invites_workspace_email_idx').on(
      t.workspaceId,
      t.email,
    ),
    tokenIdx: uniqueIndex('invites_token_hash_idx').on(t.tokenHash),
  }),
);

// Projects, conversations, messages --------------------------------

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    skillId: text('skill_id'),
    designSystemId: text('design_system_id'),
    metadata: jsonb('metadata'),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(now()),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => ({
    workspaceIdx: index('projects_workspace_idx').on(
      t.workspaceId,
      t.updatedAt,
    ),
  }),
);

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(now()),
  },
  (t) => ({
    projectIdx: index('conversations_project_idx').on(
      t.projectId,
      t.updatedAt,
    ),
  }),
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 32 }).notNull(),
    content: text('content').notNull(),
    agentId: text('agent_id'),
    agentName: text('agent_name'),
    events: jsonb('events'),
    attachments: jsonb('attachments'),
    producedFiles: jsonb('produced_files'),
    position: integer('position').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
  },
  (t) => ({
    convIdx: index('messages_conv_idx').on(t.conversationId, t.position),
  }),
);

// Runners + jobs ---------------------------------------------------

export const runners = pgTable(
  'runners',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    status: runnerStatus('status').notNull().default('pending'),
    online: boolean('online').notNull().default(false),
    version: varchar('version', { length: 64 }),
    platform: varchar('platform', { length: 64 }),
    pairedByUserId: uuid('paired_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => ({
    tokenIdx: uniqueIndex('runners_token_hash_idx').on(t.tokenHash),
    workspaceIdx: index('runners_workspace_idx').on(t.workspaceId),
  }),
);

export const runnerPairingCodes = pgTable(
  'runner_pairing_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 16 }).notNull(),
    userCode: varchar('user_code', { length: 16 }).notNull(),
    workspaceId: uuid('workspace_id').references(() => workspaces.id, {
      onDelete: 'cascade',
    }),
    consumedRunnerId: uuid('consumed_runner_id').references(() => runners.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
  },
  (t) => ({
    codeIdx: uniqueIndex('runner_pairing_codes_code_idx').on(t.code),
    userCodeIdx: uniqueIndex('runner_pairing_codes_user_code_idx').on(
      t.userCode,
    ),
  }),
);

export const runnerJobs = pgTable(
  'runner_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    messageId: uuid('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    runnerId: uuid('runner_id').references(() => runners.id, {
      onDelete: 'set null',
    }),
    status: jobStatus('status').notNull().default('queued'),
    payload: jsonb('payload').notNull(),
    error: text('error'),
    queuedAt: timestamp('queued_at', { withTimezone: true })
      .notNull()
      .default(now()),
    dispatchedAt: timestamp('dispatched_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
  },
  (t) => ({
    workspaceStatusIdx: index('runner_jobs_workspace_status_idx').on(
      t.workspaceId,
      t.status,
    ),
    runnerIdx: index('runner_jobs_runner_idx').on(t.runnerId, t.status),
  }),
);

// Artifacts in object storage --------------------------------------

export const artifacts = pgTable(
  'artifacts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    storageKey: text('storage_key').notNull(),
    contentType: varchar('content_type', { length: 128 }),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
    sha256: varchar('sha256', { length: 64 }),
    producedByJobId: uuid('produced_by_job_id').references(() => runnerJobs.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
  },
  (t) => ({
    projectIdx: index('artifacts_project_idx').on(t.projectId, t.createdAt),
    keyIdx: uniqueIndex('artifacts_storage_key_idx').on(t.storageKey),
  }),
);

// API keys + audit -------------------------------------------------

export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    scopes: jsonb('scopes').notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => ({
    tokenIdx: uniqueIndex('api_keys_token_hash_idx').on(t.tokenHash),
    workspaceIdx: index('api_keys_workspace_idx').on(t.workspaceId),
  }),
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id').references(() => workspaces.id, {
      onDelete: 'cascade',
    }),
    actorUserId: uuid('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    action: varchar('action', { length: 64 }).notNull(),
    target: text('target'),
    metadata: jsonb('metadata'),
    ip: varchar('ip', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(now()),
  },
  (t) => ({
    workspaceIdx: index('audit_log_workspace_idx').on(
      t.workspaceId,
      t.createdAt,
    ),
    actionIdx: index('audit_log_action_idx').on(t.action),
  }),
);

// Relations --------------------------------------------------------

export const usersRelations = relations(users, ({ many }) => ({
  accounts: many(accounts),
  memberships: many(memberships),
  sessions: many(sessions),
}));

export const workspacesRelations = relations(workspaces, ({ many }) => ({
  memberships: many(memberships),
  projects: many(projects),
  runners: many(runners),
}));

export const membershipsRelations = relations(memberships, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [memberships.workspaceId],
    references: [workspaces.id],
  }),
  user: one(users, {
    fields: [memberships.userId],
    references: [users.id],
  }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [projects.workspaceId],
    references: [workspaces.id],
  }),
  conversations: many(conversations),
  artifacts: many(artifacts),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  project: one(projects, {
    fields: [conversations.projectId],
    references: [projects.id],
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
}));

export const runnerJobsRelations = relations(runnerJobs, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [runnerJobs.workspaceId],
    references: [workspaces.id],
  }),
  runner: one(runners, {
    fields: [runnerJobs.runnerId],
    references: [runners.id],
  }),
  message: one(messages, {
    fields: [runnerJobs.messageId],
    references: [messages.id],
  }),
}));

// Re-exported in case downstream packages need to build compound PKs
// without re-importing from drizzle-orm/pg-core directly.
export { primaryKey };
