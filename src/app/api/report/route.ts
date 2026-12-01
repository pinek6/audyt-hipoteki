import { NextRequest, NextResponse } from 'next/server';
import { createElement, type ReactElement } from 'react';
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer';
import { getSupabaseAdmin } from '@/lib/supabaseServer';
import { RATE_LIMITS, accessTokenMatches, consumeRateLimit } from '@/lib/security';
import { reportRequestSchema } from '@/lib/validation';
import { toAuditView } from '@/lib/auditView';
import type { AuditResult } from '@/lib/refinanceEngine';
import { ReportDocument, type ReportData } from '@/lib/report/ReportDocument';
import { pl } from '@/i18n/pl';

export const maxDuration = 30;

export type ReportErrorCode = 'INVALID_INPUT' | 'RATE_LIMITED' | 'NOT_FOUND' | 'LOCKED' | 'RENDER_FAILED';

function errorResponse(error: ReportErrorCode, status: number) {
    return NextResponse.json({ success: false, error }, { status });
}

/**
 * Builds the PDF report for an audit the caller owns. The PDF is part of the paid report, so it is
 * only available once the audit has been unlocked. Everything comes from the stored audit.
 */
export async function POST(req: NextRequest) {
    let body: unknown;
    try {
        body = await req.json();
    } catch {
        return errorResponse('INVALID_INPUT', 400);
    }
    const parsed = reportRequestSchema.safeParse(body);
    if (!parsed.success) return errorResponse('INVALID_INPUT', 400);

    if (!(await consumeRateLimit(RATE_LIMITS.report))) return errorResponse('RATE_LIMITED', 429);

    const { data: row, error } = await getSupabaseAdmin()
        .from('refinance_audits')
        .select(
            'id, created_at, access_token_hash, is_paid_unlocked, full_simulation_result, current_bank, remaining_principal, remaining_months, current_interest_rate, current_rate_type, fixed_rate_end_date, property_value, current_monthly_insurance, current_early_repayment_fee_pct'
        )
        .eq('id', parsed.data.auditId)
        .maybeSingle();

    if (error || !row || !accessTokenMatches(parsed.data.accessToken, row.access_token_hash)) {
        return errorResponse('NOT_FOUND', 404);
    }
    if (!row.is_paid_unlocked) return errorResponse('LOCKED', 403);

    const createdAt = new Date(row.created_at);
    const data: ReportData = {
        reportId: String(row.id).slice(0, 8).toUpperCase(),
        createdAt,
        audit: toAuditView(row.full_simulation_result as AuditResult, true),
        input: {
            currentBank: row.current_bank ?? '—',
            remainingPrincipal: Number(row.remaining_principal),
            remainingMonths: Number(row.remaining_months),
            currentInterestRate: Number(row.current_interest_rate),
            currentRateType: row.current_rate_type,
            fixedRateEndDate: row.fixed_rate_end_date,
            propertyValue: Number(row.property_value),
            currentMonthlyInsurance: Number(row.current_monthly_insurance),
            currentEarlyRepaymentFeePct: Number(row.current_early_repayment_fee_pct),
        },
    };

    try {
        // ReportDocument renders a <Document> root, which is what renderToBuffer expects.
        const element = createElement(ReportDocument, { data }) as unknown as ReactElement<DocumentProps>;
        const pdf = await renderToBuffer(element);
        const fileName = pl.report.fileName(createdAt.toISOString().slice(0, 10));
        return new NextResponse(new Uint8Array(pdf), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `attachment; filename="${fileName}"`,
                'Cache-Control': 'no-store',
            },
        });
    } catch (err) {
        console.error('PDF report rendering failed:', err instanceof Error ? err.message : err);
        return errorResponse('RENDER_FAILED', 500);
    }
}
