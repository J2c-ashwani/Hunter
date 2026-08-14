/**
 * 1-Click Atomic Emergency Stop Manager
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { getDb } from '../db';
import { randomUUID } from 'crypto';

export class EmergencyStopManager {
  /**
   * Checks whether Emergency Stop is currently active
   */
  public static isEmergencyStopActive(): boolean {
    const db = getDb();
    const row = db.prepare('SELECT emergency_stop FROM system_settings WHERE id = ?').get('settings-global') as { emergency_stop: number } | undefined;
    return Boolean(row?.emergency_stop);
  }

  /**
   * Triggers or clears the Emergency Stop
   */
  public static setEmergencyStop(active: boolean, reason: string, actor: 'OWNER' | 'AUTONOMOUS_AGENT' = 'OWNER'): boolean {
    const db = getDb();
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE system_settings
      SET emergency_stop = ?, updated_at = ?
      WHERE id = 'settings-global'
    `).run(active ? 1 : 0, now);

    // Record audit log
    db.prepare(`
      INSERT INTO audit_logs (
        id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `audit-${randomUUID().slice(0, 8)}`,
      now,
      'EmergencyStopManager',
      active ? 'EMERGENCY_STOP_ENGAGED' : 'EMERGENCY_STOP_DISENGAGED',
      'system_settings',
      actor,
      active ? 'BLOCKED' : 'PASS',
      reason,
      JSON.stringify({ emergencyStop: active })
    );

    // Record security event
    db.prepare(`
      INSERT INTO security_events (
        id, timestamp, severity, event_type, source_domain, details, sanitized_payload_summary
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      `sec-${randomUUID().slice(0, 8)}`,
      now,
      active ? 'CRITICAL' : 'INFO',
      'EMERGENCY_STOP_TRIGGERED',
      'system.internal',
      `Emergency stop status changed to: ${active ? 'ENGAGED' : 'DISENGAGED'} by ${actor}. Reason: ${reason}`,
      `State: ${active}`
    );

    return active;
  }
}
