import type { JsonValue } from '../common';
import type { MessageId, RunnerJobId } from '../ids';
import type { ProducedFile } from '../api/messages';

/**
 * SSE event union emitted to the browser by
 * `GET /api/.../messages/[id]/events`.
 *
 * Wire format: each event is a single `data: <json>\n\n` line.
 */
export type SseEvent =
  | { type: 'queued'; messageId: MessageId; jobId: RunnerJobId }
  | { type: 'dispatched'; messageId: MessageId; jobId: RunnerJobId }
  | { type: 'started'; messageId: MessageId; jobId: RunnerJobId }
  | { type: 'chunk'; messageId: MessageId; delta: string }
  | { type: 'agent-event'; messageId: MessageId; payload: JsonValue }
  | { type: 'file'; messageId: MessageId; file: ProducedFile }
  | {
      type: 'finished';
      messageId: MessageId;
      jobId: RunnerJobId;
      status: 'succeeded' | 'failed' | 'cancelled';
      error?: string;
    }
  | { type: 'heartbeat' };
