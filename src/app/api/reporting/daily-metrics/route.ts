// src/app/api/reporting/daily-metrics/route.ts
//
// One finished IST day of aggregate counts for the BoardEdge Daily Metrics
// Sheet. Read-only. Needs `Authorization: Bearer <reporting secret>` and
// refuses everything while that secret is unset. The checks are in
// src/lib/reporting/handler.ts; the definitions are in docs/daily-metrics.md.

import type { NextRequest } from "next/server";
import { handleDailyMetricsRequest } from "@/lib/reporting/handler";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  return handleDailyMetricsRequest(request, {
    env: process.env,
    now: Date.now,
    createClient: createAdminClient,
  });
}
