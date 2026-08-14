import { NextRequest, NextResponse } from 'next/server';
import { signSession, verifySession, SESSION_COOKIE_NAME } from '@/lib/auth/session';
import { getEnv } from '@/lib/config/env';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const check = verifySession(sessionCookie);
  if (!check.valid) {
    return NextResponse.json({ authenticated: false, error: 'Session expired or invalid' }, { status: 401 });
  }

  return NextResponse.json({ authenticated: true, ownerId: check.ownerId });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const secretProvided = body.secret || body.apiKey;
  const env = getEnv();

  if (!secretProvided || (secretProvided !== env.OWNER_API_KEY && secretProvided !== env.AUTH_SECRET)) {
    return NextResponse.json({ success: false, error: 'Invalid owner credentials' }, { status: 401 });
  }

  const token = signSession('owner-pasteur-001', Date.now());
  const response = NextResponse.json({ success: true, message: 'Session authenticated successfully' });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 24 * 60 * 60, // 24h
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ success: true, message: 'Session terminated' });
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
