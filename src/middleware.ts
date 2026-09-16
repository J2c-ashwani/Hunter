import { NextRequest, NextResponse } from 'next/server';

// Next.js middleware runs on the Edge runtime
// We can't import heavy Node.js modules here, so we do a lightweight check
// and let the individual route handlers do the full validateApiAuth() call.
// Instead, this middleware checks for the PRESENCE of auth credentials.

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  
  // Allow all read-only GET requests so dashboard metrics, opportunities, and claims render live in real-time
  if (req.method === 'GET') return NextResponse.next();

  // Allow health probe, cron, webhooks, auth, and public machine-payable service endpoints (/api/paid/) without credentials
  if (pathname === '/api/health') return NextResponse.next();
  if (pathname.startsWith('/api/auth/')) return NextResponse.next();
  if (pathname.startsWith('/api/cron/')) return NextResponse.next();
  if (pathname.startsWith('/api/sales/webhooks/')) return NextResponse.next();
  if (pathname.startsWith('/api/paid/')) return NextResponse.next();
  
  // For mutating requests (POST, PUT, DELETE, PATCH), require auth credentials
  if (pathname.startsWith('/api/')) {
    const hasSession = req.cookies.has('__session_pasteur_owner');
    const hasBearer = req.headers.get('authorization')?.startsWith('Bearer ');
    const hasApiKey = req.headers.get('x-api-key');
    const hasWorkerSecret = req.headers.get('x-worker-secret');
    const hasEmergencyKey = req.headers.get('x-emergency-key');
    
    if (!hasSession && !hasBearer && !hasApiKey && !hasWorkerSecret && !hasEmergencyKey) {
      return NextResponse.json(
        { error: 'UNAUTHORIZED: Authentication required. Provide session cookie, Bearer token, or API key.' },
        { status: 401 }
      );
    }
  }
  
  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*'],
};
