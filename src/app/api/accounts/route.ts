import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const owner = db.prepare('SELECT * FROM owner_profile LIMIT 1').get() as any;

  if (!owner) {
    return Response.json({ error: 'Owner profile not initialized' }, { status: 404 });
  }

  return Response.json({
    owner: {
      id: owner.id,
      fullName: owner.full_name,
      email: owner.email,
      country: owner.country,
      region: owner.region,
      jurisdictions: JSON.parse(owner.jurisdictions || '["GLOBAL"]'),
      languages: JSON.parse(owner.languages || '["English"]'),
      paypalEmail: owner.paypal_email,
      paypalKycVerified: Boolean(owner.paypal_kyc_verified),
      bankAccountConfigured: Boolean(owner.bank_account_configured),
      bankRoutingDetailsMasked: owner.bank_routing_details_masked,
      taxPanProvided: Boolean(owner.tax_pan_provided),
      purposeCode: owner.purpose_code,
      verifiedPlatforms: JSON.parse(owner.verified_platforms || '[]'),
      createdAt: owner.created_at,
      updatedAt: owner.updated_at,
    },
  });
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE owner_profile
    SET full_name = ?, email = ?, country = ?, region = ?, jurisdictions = ?,
        languages = ?, paypal_email = ?, purpose_code = ?, updated_at = ?
    WHERE id = 'owner-pasteur-001'
  `).run(
    body.fullName,
    body.email,
    body.country,
    body.region,
    JSON.stringify(body.jurisdictions || ['GLOBAL']),
    JSON.stringify(body.languages || ['English']),
    body.paypalEmail,
    body.purposeCode || 'P0802',
    now
  );

  return Response.json({ success: true, message: 'Owner profile updated successfully.' });
}
