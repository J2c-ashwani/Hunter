/**
 * Redirect Route: /.well-known/llms.txt -> /llms.txt (P0-4)
 * Canonical discovery manifest is served at root /llms.txt.
 */

import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.pathname = '/llms.txt';
  return NextResponse.redirect(url, 308);
}
