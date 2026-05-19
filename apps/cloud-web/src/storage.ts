import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type {
  ProjectId,
  WorkspaceId,
} from '@open-design/cloud-contracts';
import { env } from './env';

let cached: S3Client | null = null;

function client(): S3Client {
  if (cached) return cached;
  cached = new S3Client({
    region: env().STORAGE_REGION,
    endpoint: env().STORAGE_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env().STORAGE_ACCESS_KEY_ID,
      secretAccessKey: env().STORAGE_SECRET_ACCESS_KEY,
    },
  });
  return cached;
}

export function artifactKey(args: {
  workspaceId: WorkspaceId;
  projectId: ProjectId;
  artifactId: string;
  filename: string;
}): string {
  return `workspaces/${args.workspaceId}/projects/${args.projectId}/artifacts/${args.artifactId}/${args.filename}`;
}

export async function signUploadUrl(args: {
  storageKey: string;
  contentType: string;
  /** Max URL lifetime in seconds. Default 15 minutes. */
  ttlSeconds?: number;
}): Promise<{ url: string; expiresAt: string }> {
  const ttl = args.ttlSeconds ?? 900;
  const cmd = new PutObjectCommand({
    Bucket: env().STORAGE_BUCKET,
    Key: args.storageKey,
    ContentType: args.contentType,
  });
  const url = await getSignedUrl(client(), cmd, { expiresIn: ttl });
  return {
    url,
    expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
  };
}

export async function signDownloadUrl(args: {
  storageKey: string;
  ttlSeconds?: number;
}): Promise<{ url: string; expiresAt: string }> {
  const ttl = args.ttlSeconds ?? 900;
  const cmd = new GetObjectCommand({
    Bucket: env().STORAGE_BUCKET,
    Key: args.storageKey,
  });
  const url = await getSignedUrl(client(), cmd, { expiresIn: ttl });
  return {
    url,
    expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
  };
}
