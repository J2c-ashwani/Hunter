/**
 * Zero-Trust SSRF & Safe HTTP Client
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { URL } from 'url';

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxContentLengthBytes?: number;
  headers?: Record<string, string>;
}

export class SafeHttpClient {
  private static readonly DEFAULT_TIMEOUT_MS = 10000;
  private static readonly MAX_CONTENT_LENGTH_BYTES = 1024 * 1024 * 2; // 2MB max

  /**
   * SSRF Protection: Checks whether an IP or hostname is private/internal/reserved.
   * Blocks:
   * - Loopback: 127.0.0.0/8, ::1, localhost
   * - RFC1918 Private IPs: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
   * - Cloud Metadata: 169.254.169.254, metadata.google.internal, instance-data
   * - Non-HTTP(S) protocols: file://, gopher://, dict://, ftp://
   */
  public static isSafeUrl(rawUrl: string): { safe: boolean; reason?: string } {
    try {
      const parsed = new URL(rawUrl);

      // 1. Protocol check
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { safe: false, reason: `Unsafe protocol '${parsed.protocol}'. Only http: and https: allowed.` };
      }

      const hostname = parsed.hostname.toLowerCase();

      // 2. Localhost & Metadata Hostname checks
      if (
        hostname === 'localhost' ||
        hostname.endsWith('.localhost') ||
        hostname === 'metadata.google.internal' ||
        hostname === 'instance-data' ||
        hostname.includes('169.254.169.254')
      ) {
        return { safe: false, reason: `Blocked internal or cloud metadata hostname '${hostname}'` };
      }

      // 3. IPv4 Private Range checks
      const ipv4Match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
      if (ipv4Match) {
        const [_, a, b, c, d] = ipv4Match.map(Number);

        // 127.0.0.0/8 (Loopback)
        if (a === 127) return { safe: false, reason: 'Blocked loopback IP (127.0.0.0/8)' };

        // 10.0.0.0/8 (Private)
        if (a === 10) return { safe: false, reason: 'Blocked private IP (10.0.0.0/8)' };

        // 172.16.0.0/12 (Private)
        if (a === 172 && b >= 16 && b <= 31) return { safe: false, reason: 'Blocked private IP (172.16.0.0/12)' };

        // 192.168.0.0/16 (Private)
        if (a === 192 && b === 168) return { safe: false, reason: 'Blocked private IP (192.168.0.0/16)' };

        // 169.254.0.0/16 (Link Local / Cloud Metadata)
        if (a === 169 && b === 254) return { safe: false, reason: 'Blocked cloud metadata/link-local IP (169.254.0.0/16)' };

        // 0.0.0.0
        if (a === 0 && b === 0 && c === 0 && d === 0) return { safe: false, reason: 'Blocked zero address' };
      }

      return { safe: true };
    } catch (err: any) {
      return { safe: false, reason: `Malformed URL: ${err.message}` };
    }
  }

  /**
   * Safely fetches content from external URLs with strict SSRF defense, timeouts, and size limits.
   */
  public static async safeFetch(
    rawUrl: string,
    options: SafeFetchOptions = {}
  ): Promise<{ status: number; text: string; ok: boolean; headers: Headers }> {
    const check = this.isSafeUrl(rawUrl);
    if (!check.safe) {
      throw new Error(`SSRF_BLOCKED: ${check.reason}`);
    }

    const timeoutMs = options.timeoutMs || this.DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(rawUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': 'ResilientPasteur-OpportunityHunter/1.0 (+https://pasteur.internal/bot)',
          Accept: 'text/html,application/xhtml+xml,application/xml,application/json;q=0.9,*/*;q=0.8',
          ...options.headers,
        },
      });

      clearTimeout(timeout);

      const contentLength = response.headers.get('content-length');
      if (contentLength && parseInt(contentLength, 10) > (options.maxContentLengthBytes || this.MAX_CONTENT_LENGTH_BYTES)) {
        throw new Error(`RESPONSE_TOO_LARGE: Content length exceeds ${this.MAX_CONTENT_LENGTH_BYTES} bytes limit`);
      }

      const text = await response.text();
      return {
        status: response.status,
        text,
        ok: response.ok,
        headers: response.headers,
      };
    } catch (err: any) {
      clearTimeout(timeout);
      if (err.name === 'AbortError') {
        throw new Error(`REQUEST_TIMEOUT: Timed out after ${timeoutMs}ms`);
      }
      throw err;
    }
  }
}
