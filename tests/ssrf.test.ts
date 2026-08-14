import { describe, it, expect } from 'vitest';
import { SafeHttpClient } from '../src/lib/engine/http-client';

describe('SSRF & Web Perimeter Defense', () => {
  it('should allow legitimate public HTTP/HTTPS URLs', () => {
    expect(SafeHttpClient.isSafeUrl('https://api.github.com/advisories').safe).toBe(true);
    expect(SafeHttpClient.isSafeUrl('https://www.ftc.gov/enforcement/refunds').safe).toBe(true);
    expect(SafeHttpClient.isSafeUrl('http://example.com/bounty').safe).toBe(true);
  });

  it('should block localhost and loopback addresses (127.0.0.0/8)', () => {
    expect(SafeHttpClient.isSafeUrl('http://localhost:3000/admin').safe).toBe(false);
    expect(SafeHttpClient.isSafeUrl('http://127.0.0.1:8080/internal').safe).toBe(false);
    expect(SafeHttpClient.isSafeUrl('http://127.0.0.254/secret').safe).toBe(false);
  });

  it('should block AWS/GCP/Azure cloud metadata addresses (169.254.169.254)', () => {
    expect(SafeHttpClient.isSafeUrl('http://169.254.169.254/latest/meta-data/').safe).toBe(false);
    expect(SafeHttpClient.isSafeUrl('http://metadata.google.internal/computeMetadata/v1/').safe).toBe(false);
  });

  it('should block RFC1918 private network addresses (10.x, 172.16-31.x, 192.168.x)', () => {
    expect(SafeHttpClient.isSafeUrl('http://10.0.0.1/admin').safe).toBe(false);
    expect(SafeHttpClient.isSafeUrl('http://172.16.0.5/api').safe).toBe(false);
    expect(SafeHttpClient.isSafeUrl('http://192.168.1.1/router').safe).toBe(false);
  });

  it('should reject non-HTTP protocols like file://, ftp://, gopher://', () => {
    expect(SafeHttpClient.isSafeUrl('file:///etc/passwd').safe).toBe(false);
    expect(SafeHttpClient.isSafeUrl('ftp://example.com/file').safe).toBe(false);
    expect(SafeHttpClient.isSafeUrl('gopher://example.com').safe).toBe(false);
  });
});
