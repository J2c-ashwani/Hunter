/**
 * Job Queue Resilience & In-Flight Crash Recovery Manager
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { getDb } from '../db';
import { randomUUID } from 'crypto';

export interface RecoveryReport {
  recoveredClaimsCount: number;
  dbIntegrityStatus: string;
  walCheckpointed: boolean;
  timestamp: string;
}

export class QueueResilienceManager {
  /**
   * Recovers stranded in-flight claims if a worker crashes or server reboots mid-execution
   */
  public static recoverStrandedClaims(timeoutMinutes: number = 15): RecoveryReport {
    const db = getDb();
    const now = new Date().toISOString();
    const cutoffTime = new Date(Date.now() - timeoutMinutes * 60 * 1000).toISOString();

    // 1. Check database integrity
    const integrityCheck = db.prepare('PRAGMA integrity_check').get() as any;
    const dbIntegrityStatus = integrityCheck ? Object.values(integrityCheck)[0] as string : 'UNKNOWN';

    // 2. Checkpoint SQLite WAL to disk to ensure zero data loss on reboot
    let walCheckpointed = false;
    try {
      db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').run();
      walCheckpointed = true;
    } catch (e) {
      console.warn('[QueueResilience] WAL checkpoint warning:', e);
    }

    // 3. Find stranded claims stuck in 'EXECUTING' state older than cutoff
    const strandedClaims = db.prepare(`
      SELECT c.id, c.opportunity_id, c.executed_at, o.title
      FROM opportunity_claims c
      JOIN opportunities o ON c.opportunity_id = o.id
      WHERE c.execution_status = 'EXECUTING'
        AND c.executed_at < ?
    `).all(cutoffTime) as any[];

    let recoveredClaimsCount = 0;

    for (const claim of strandedClaims) {
      // Safely reset opportunity state back to READY or mark claim failed with recovery note
      db.prepare(`
        UPDATE opportunity_claims
        SET execution_status = 'FAILED',
            error_message = 'Process crashed or rebooted mid-execution. Safe state recovered by QueueResilienceManager.'
        WHERE id = ?
      `).run(claim.id);

      db.prepare(`
        UPDATE opportunities
        SET status = 'READY',
            status_reason = 'Previous claim attempt timed out after unexpected worker crash. Re-queued for autonomous execution.',
            updated_at = ?
        WHERE id = ?
      `).run(now, claim.opportunity_id);

      // Audit Log recovery event
      db.prepare(`
        INSERT INTO audit_logs (
          id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
        ) VALUES (?, ?, 'QueueResilienceManager', 'STRANDED_CLAIM_RECOVERED', ?, 'SYSTEM_CRON', 'PASS', ?, ?)
      `).run(
        `audit-${randomUUID().slice(0, 8)}`,
        now,
        claim.opportunity_id,
        `Stranded in-flight claim ${claim.id} recovered after timeout. Re-queued opportunity as READY.`,
        JSON.stringify({ claimId: claim.id, originalExecutedAt: claim.executed_at })
      );

      recoveredClaimsCount++;
    }

    return {
      recoveredClaimsCount,
      dbIntegrityStatus,
      walCheckpointed,
      timestamp: now,
    };
  }
}
