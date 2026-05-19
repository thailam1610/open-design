import type { WebSocket } from 'ws';
import type { RunnerId, WorkspaceId } from '@open-design/cloud-contracts';

interface RunnerConn {
  ws: WebSocket;
  runnerId: RunnerId;
  workspaceId: WorkspaceId;
  connectedAt: number;
  lastHeartbeatAt: number;
}

/**
 * In-memory registry of currently-connected runners on this gateway
 * instance. Persisted state (online flag, last heartbeat) is mirrored
 * to Postgres for cross-instance visibility — but routing decisions
 * happen locally on whichever instance the runner is connected to.
 *
 * If we ever run >1 gateway replica we will add a sticky-routing layer
 * (NATS or Redis pub/sub) so the right instance gets the dispatch.
 */
export class RunnerRegistry {
  private byRunner = new Map<string, RunnerConn>();
  private byWorkspace = new Map<string, Set<string>>();

  add(conn: RunnerConn): void {
    const prev = this.byRunner.get(conn.runnerId);
    if (prev) {
      try {
        prev.ws.close(4003, 'replaced by newer connection');
      } catch {
        /* ignore */
      }
      this.remove(prev.runnerId);
    }
    this.byRunner.set(conn.runnerId, conn);
    const set = this.byWorkspace.get(conn.workspaceId) ?? new Set<string>();
    set.add(conn.runnerId);
    this.byWorkspace.set(conn.workspaceId, set);
  }

  remove(runnerId: string): void {
    const conn = this.byRunner.get(runnerId);
    if (!conn) return;
    this.byRunner.delete(runnerId);
    const set = this.byWorkspace.get(conn.workspaceId);
    if (set) {
      set.delete(runnerId);
      if (set.size === 0) this.byWorkspace.delete(conn.workspaceId);
    }
  }

  get(runnerId: string): RunnerConn | undefined {
    return this.byRunner.get(runnerId);
  }

  pickForWorkspace(workspaceId: string): RunnerConn | undefined {
    const ids = this.byWorkspace.get(workspaceId);
    if (!ids) return undefined;
    // v1 strategy: first runner seen wins. v2: least-loaded.
    for (const id of ids) {
      const c = this.byRunner.get(id);
      if (c) return c;
    }
    return undefined;
  }

  touchHeartbeat(runnerId: string, now: number): void {
    const c = this.byRunner.get(runnerId);
    if (c) c.lastHeartbeatAt = now;
  }

  reapStale(now: number, timeoutMs: number): RunnerConn[] {
    const stale: RunnerConn[] = [];
    for (const conn of this.byRunner.values()) {
      if (now - conn.lastHeartbeatAt > timeoutMs) stale.push(conn);
    }
    for (const conn of stale) this.remove(conn.runnerId);
    return stale;
  }

  size(): number {
    return this.byRunner.size;
  }
}
