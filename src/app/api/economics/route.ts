import { CostGovernor } from '@/lib/engine/cost-governor';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const economics = await CostGovernor.getEconomicsSummary();
    return Response.json({ success: true, economics });
  } catch (err: any) {
    return Response.json({ success: false, error: err.message }, { status: 500 });
  }
}
