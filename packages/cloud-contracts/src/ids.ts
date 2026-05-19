/**
 * Branded ID types. They are still strings at runtime but mistakes
 * crossing them (e.g. passing a UserId where a WorkspaceId is expected)
 * become compile errors. Use the brand helper to construct.
 */
declare const brand: unique symbol;
type Brand<T, B> = T & { readonly [brand]: B };

export type UserId = Brand<string, 'UserId'>;
export type WorkspaceId = Brand<string, 'WorkspaceId'>;
export type ProjectId = Brand<string, 'ProjectId'>;
export type ConversationId = Brand<string, 'ConversationId'>;
export type MessageId = Brand<string, 'MessageId'>;
export type RunnerId = Brand<string, 'RunnerId'>;
export type RunnerJobId = Brand<string, 'RunnerJobId'>;
export type ArtifactId = Brand<string, 'ArtifactId'>;

export const asUserId = (s: string) => s as UserId;
export const asWorkspaceId = (s: string) => s as WorkspaceId;
export const asProjectId = (s: string) => s as ProjectId;
export const asConversationId = (s: string) => s as ConversationId;
export const asMessageId = (s: string) => s as MessageId;
export const asRunnerId = (s: string) => s as RunnerId;
export const asRunnerJobId = (s: string) => s as RunnerJobId;
export const asArtifactId = (s: string) => s as ArtifactId;
