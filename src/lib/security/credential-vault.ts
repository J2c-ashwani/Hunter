/**
 * Credential Vault (P0-1)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Implements hardened, cryptographically secure credential storage using AES-256-GCM.
 * Mandates:
 * - ZERO database plaintext for API keys and claim codes.
 * - ZERO plaintext in audit logs, Sentry, or console telemetry.
 * - Credential masking and SHA-256 fingerprinting for audit trails.
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface EncryptedSecret {
  ciphertext: string;
  iv: string;
  authTag: string;
  fingerprint: string; // SHA-256 prefix for audit logging without leaking the secret
  updatedAt: string;
}

export class CredentialVault {
  private static readonly ALGORITHM = 'aes-256-gcm';
  private static readonly VAULT_FILE = path.join(process.cwd(), '.vault.enc.json');

  /**
   * Derive a 32-byte master encryption key from AUTH_SECRET or INTERNAL_WORKER_SECRET.
   */
  private static getMasterKey(): Buffer {
    const secret = process.env.CREDENTIAL_VAULT_MASTER_KEY || process.env.AUTH_SECRET || process.env.INTERNAL_WORKER_SECRET;
    if (!secret) {
      throw new Error('FATAL: No cryptographic master key configured for CredentialVault (CREDENTIAL_VAULT_MASTER_KEY or AUTH_SECRET required).');
    }
    return crypto.createHash('sha256').update(secret).digest();
  }

  /**
   * Encrypt a plaintext secret using AES-256-GCM.
   */
  public static encrypt(plaintext: string): EncryptedSecret {
    const key = this.getMasterKey();
    const iv = crypto.randomBytes(12); // 96-bit IV for AES-GCM
    const cipher = crypto.createCipheriv(this.ALGORITHM, key, iv);

    let ciphertext = cipher.update(plaintext, 'utf8', 'hex');
    ciphertext += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');

    const fingerprint = crypto.createHash('sha256').update(plaintext).digest('hex').slice(0, 12);

    return {
      ciphertext,
      iv: iv.toString('hex'),
      authTag,
      fingerprint: `fp_${fingerprint}`,
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Decrypt an encrypted secret using AES-256-GCM.
   */
  public static decrypt(encrypted: EncryptedSecret): string {
    const key = this.getMasterKey();
    const decipher = crypto.createDecipheriv(
      this.ALGORITHM,
      key,
      Buffer.from(encrypted.iv, 'hex')
    );
    decipher.setAuthTag(Buffer.from(encrypted.authTag, 'hex'));

    let decrypted = decipher.update(encrypted.ciphertext, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  /**
   * Store a secret securely in the local vault file.
   */
  public static storeSecret(name: string, plaintext: string): EncryptedSecret {
    const encrypted = this.encrypt(plaintext);
    let store: Record<string, EncryptedSecret> = {};

    if (fs.existsSync(this.VAULT_FILE)) {
      try {
        store = JSON.parse(fs.readFileSync(this.VAULT_FILE, 'utf8'));
      } catch {
        store = {};
      }
    }

    store[name] = encrypted;
    fs.writeFileSync(this.VAULT_FILE, JSON.stringify(store, null, 2), { mode: 0o600 });
    return encrypted;
  }

  /**
   * Retrieve a secret securely from the vault or environment.
   */
  public static getSecret(name: string): string | null {
    // 1. Check environment variable first (if already set securely)
    if (process.env[name]) {
      return process.env[name] as string;
    }

    // 2. Check encrypted local vault
    if (fs.existsSync(this.VAULT_FILE)) {
      try {
        const store: Record<string, EncryptedSecret> = JSON.parse(fs.readFileSync(this.VAULT_FILE, 'utf8'));
        if (store[name]) {
          return this.decrypt(store[name]);
        }
      } catch {
        return null;
      }
    }

    return null;
  }

  /**
   * Produce a safe, masked audit representation of a credential (e.g. sk_...4a2b).
   * Safe for logging and telemetry.
   */
  public static maskSecret(secret?: string | null): string {
    if (!secret || secret.length < 8) return '[UNSET]';
    const prefix = secret.slice(0, 4);
    const suffix = secret.slice(-4);
    return `${prefix}...${suffix}`;
  }
}
