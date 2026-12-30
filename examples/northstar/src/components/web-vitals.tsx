'use client';

import { reportWebVital } from '@substrate-platform/observability/vitals';
import { useReportWebVitals } from 'next/web-vitals';

/** Render once in the root layout to stream Web Vitals to /api/vitals. */
export function WebVitals() {
  useReportWebVitals(reportWebVital);
  return null;
}
