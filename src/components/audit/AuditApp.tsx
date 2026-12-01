'use client';

import { useRef, useState } from 'react';
import { ChevronDown, PhoneCall, RefreshCw, TrendingDown } from 'lucide-react';
import { pl } from '@/i18n/pl';
import type { AuditView } from '@/lib/auditView';
import type { UserLoanInput } from '@/lib/refinanceEngine';
import type { ScreenshotExtraction } from '@/lib/validation';
import {
    type ActionErrorCode,
    executeRefinanceAudit,
    submitOfferFeedback,
    submitPartnerLead,
    subscribeRateMonitor,
    unlockAuditWithPromoCode,
} from '@/app/actions/auditActions';
import type { ScreenshotErrorCode } from '@/app/api/parse-screenshot/route';
import { LoanForm } from './LoanForm';
import { VerdictCard } from './VerdictCard';
import { ComparisonPanel } from './ComparisonPanel';
import { OfferList } from './OfferList';
import { UnlockPanel } from './UnlockPanel';
import { LeadModal, type LeadFormData } from './LeadModal';
import { MonitoringCard, type MonitoringFormData } from './MonitoringCard';
import { ReportDownloadButton } from './ReportDownloadButton';
import { OfferFeedbackCard, type OfferFeedbackData } from './OfferFeedbackCard';
import {
    DEFAULT_LOAN_FORM_VALUES,
    type LoanFormValues,
    applyScreenshotExtraction,
    toUserLoanInput,
} from './loanFormValues';

interface AuditSession {
    auditId: string;
    accessToken: string;
    audit: AuditView;
    /** Exactly what was audited, so results never mix with later form edits. */
    input: UserLoanInput;
    values: LoanFormValues;
}

type ScreenshotResponse =
    | { success: true; data: ScreenshotExtraction }
    | { success: false; error: ScreenshotErrorCode };

const actionErrorMessage = (code: ActionErrorCode) => pl.actionErrors[code] ?? pl.unexpectedError;

function sameValues(a: LoanFormValues, b: LoanFormValues): boolean {
    return (Object.keys(a) as (keyof LoanFormValues)[]).every((k) => a[k] === b[k]);
}

function EmptyState() {
    return (
        <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
            <TrendingDown className="mb-3 h-12 w-12 text-emerald-500" />
            <h3 className="text-lg font-semibold text-slate-800">{pl.emptyState.title}</h3>
            <p className="mt-1 max-w-md text-sm text-slate-500">{pl.emptyState.body}</p>
            <ol className="mt-6 grid w-full max-w-lg gap-3 text-left sm:grid-cols-3">
                {pl.howItWorks.map((step, idx) => (
                    <li key={step.title} className="rounded-xl bg-slate-50 p-3">
                        <span className="mb-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                            {idx + 1}
                        </span>
                        <p className="text-xs font-semibold text-slate-800">{step.title}</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{step.body}</p>
                    </li>
                ))}
            </ol>
        </div>
    );
}

function LoadingState() {
    return (
        <div className="space-y-4" aria-busy="true" aria-live="polite">
            <span className="sr-only">{pl.form.submitting}</span>
            {[180, 320, 220].map((h) => (
                <div key={h} className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6" style={{ height: h }}>
                    <div className="h-4 w-1/3 rounded bg-slate-200" />
                    <div className="mt-4 h-3 w-2/3 rounded bg-slate-100" />
                    <div className="mt-2 h-3 w-1/2 rounded bg-slate-100" />
                </div>
            ))}
        </div>
    );
}

export function AuditApp() {
    const [formValues, setFormValues] = useState<LoanFormValues>(DEFAULT_LOAN_FORM_VALUES);
    const [isParsingScreenshot, setIsParsingScreenshot] = useState(false);
    const [screenshotFeedback, setScreenshotFeedback] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [auditError, setAuditError] = useState<string | null>(null);
    const [session, setSession] = useState<AuditSession | null>(null);
    const [showLeadModal, setShowLeadModal] = useState(false);
    const resultsRef = useRef<HTMLElement>(null);

    async function handleScreenshot(file: File) {
        setIsParsingScreenshot(true);
        setScreenshotFeedback(null);
        try {
            const formData = new FormData();
            formData.append('image', file);
            const res = await fetch('/api/parse-screenshot', { method: 'POST', body: formData });
            const json = (await res.json()) as ScreenshotResponse;

            if (!json.success) {
                setScreenshotFeedback(pl.screenshot.errors[json.error] ?? pl.screenshot.genericError);
                return;
            }
            setFormValues((current) => applyScreenshotExtraction(current, json.data));
            setScreenshotFeedback(json.data.confidenceNote || pl.screenshot.defaultFeedback);
        } catch {
            setScreenshotFeedback(pl.screenshot.genericError);
        } finally {
            setIsParsingScreenshot(false);
        }
    }

    async function handleRunAudit() {
        setIsSubmitting(true);
        setAuditError(null);
        // On mobile the results sit below the form: bring them into view right away.
        if (window.matchMedia('(max-width: 1023px)').matches) {
            requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        }
        try {
            const input = toUserLoanInput(formValues);
            const res = await executeRefinanceAudit(input);
            if (res.ok) {
                setSession({ ...res.data, input, values: formValues });
            } else {
                setAuditError(actionErrorMessage(res.error));
            }
        } catch {
            setAuditError(pl.unexpectedError);
        } finally {
            setIsSubmitting(false);
        }
    }

    async function handleUnlock(code: string): Promise<string | null> {
        if (!session) return pl.actionErrors.NOT_FOUND;
        try {
            const res = await unlockAuditWithPromoCode({
                auditId: session.auditId,
                accessToken: session.accessToken,
                code,
            });
            if (!res.ok) return actionErrorMessage(res.error);
            setSession({ ...session, audit: res.data });
            return null;
        } catch {
            return pl.unexpectedError;
        }
    }

    async function handleLeadSubmit(data: LeadFormData): Promise<string | null> {
        if (!session) return pl.actionErrors.NOT_FOUND;
        try {
            const res = await submitPartnerLead({
                auditId: session.auditId,
                accessToken: session.accessToken,
                ...data,
            });
            return res.ok ? null : actionErrorMessage(res.error);
        } catch {
            return pl.unexpectedError;
        }
    }

    async function handleMonitorSubmit(data: MonitoringFormData): Promise<string | null> {
        if (!session) return pl.actionErrors.NOT_FOUND;
        try {
            const res = await subscribeRateMonitor({
                auditId: session.auditId,
                accessToken: session.accessToken,
                ...data,
            });
            return res.ok ? null : actionErrorMessage(res.error);
        } catch {
            return pl.unexpectedError;
        }
    }

    async function handleFeedbackSubmit(data: OfferFeedbackData): Promise<string | null> {
        if (!session) return pl.actionErrors.NOT_FOUND;
        try {
            const res = await submitOfferFeedback({ auditId: session.auditId, accessToken: session.accessToken, ...data });
            return res.ok ? null : actionErrorMessage(res.error);
        } catch {
            return pl.unexpectedError;
        }
    }

    const audit = session?.audit;
    const isStale = session !== null && !sameValues(session.values, formValues);

    return (
        <>
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 sm:py-8 lg:grid-cols-12 lg:gap-8">
                <section className="min-w-0 lg:col-span-5">
                    <div className="lg:sticky lg:top-4">
                        <LoanForm
                            values={formValues}
                            onChange={setFormValues}
                            onSubmit={handleRunAudit}
                            isSubmitting={isSubmitting}
                            isParsingScreenshot={isParsingScreenshot}
                            screenshotFeedback={screenshotFeedback}
                            onScreenshot={handleScreenshot}
                        />
                    </div>
                </section>

                <section ref={resultsRef} className="min-w-0 scroll-mt-4 space-y-6 lg:col-span-7" aria-live="polite">
                    {auditError && (
                        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
                            {auditError}
                        </p>
                    )}

                    {isSubmitting ? (
                        <LoadingState />
                    ) : !audit || !session ? (
                        <EmptyState />
                    ) : (
                        <>
                            {isStale && (
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                                    <span>{pl.stale}</span>
                                    <button
                                        type="button"
                                        onClick={handleRunAudit}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                                    >
                                        <RefreshCw className="h-3.5 w-3.5" />
                                        {pl.recalculate}
                                    </button>
                                </div>
                            )}

                            <VerdictCard audit={audit} />
                            {/* The PDF is part of the paid report. */}
                            {audit.isUnlocked && (
                                <ReportDownloadButton auditId={session.auditId} accessToken={session.accessToken} />
                            )}

                            {audit.verdict === 'NOT_WORTH_IT' && (
                                <>
                                    {/* Not worth it today: the next step is monitoring, not buying a report. */}
                                    <MonitoringCard
                                        monthsUntilFixedEnds={audit.monthsUntilFixedEnds}
                                        onSubmit={handleMonitorSubmit}
                                    />

                                    {audit.offerTeasers.length > 0 && (
                                        <details className="group rounded-2xl border border-slate-200 bg-white shadow-sm">
                                            <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
                                                <span className="flex-1">
                                                    <span className="block text-sm font-semibold text-slate-900">
                                                        {pl.monitoring.details}
                                                    </span>
                                                    <span className="block text-xs text-slate-500">
                                                        {pl.monitoring.detailsHint}
                                                    </span>
                                                </span>
                                                <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180" />
                                            </summary>
                                            <div className="space-y-6 border-t border-slate-100 p-3 sm:p-4">
                                                <ComparisonPanel
                                                    audit={audit}
                                                    currentInterestRate={session.input.currentInterestRate}
                                                    currentRemainingMonths={session.input.remainingMonths}
                                                />
                                                <OfferList audit={audit} />
                                            </div>
                                        </details>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => setShowLeadModal(true)}
                                        className="flex w-full items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 underline-offset-2 hover:text-emerald-700 hover:underline"
                                    >
                                        <PhoneCall className="h-3.5 w-3.5 shrink-0" />
                                        {pl.monitoring.expertLink}
                                    </button>
                                </>
                            )}

                            {(audit.verdict === 'STRONGLY_RECOMMENDED' || audit.verdict === 'WORTH_CONSIDERING') && (
                                <>
                                    <ComparisonPanel
                                        audit={audit}
                                        currentInterestRate={session.input.currentInterestRate}
                                        currentRemainingMonths={session.input.remainingMonths}
                                    />
                                    <OfferList audit={audit}>
                                        <div className="space-y-3 border-t border-slate-100 pt-4">
                                            {!audit.isUnlocked && <UnlockPanel onUnlock={handleUnlock} />}
                                            <button
                                                type="button"
                                                onClick={() => setShowLeadModal(true)}
                                                className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-white px-3 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50"
                                            >
                                                <PhoneCall className="h-4 w-4 shrink-0" />
                                                {pl.lead.cta}
                                            </button>
                                        </div>
                                    </OfferList>
                                </>
                            )}
                            {audit.verdict !== 'SUBSIDY_BLOCKED' && <OfferFeedbackCard onSubmit={handleFeedbackSubmit} />}
                        </>
                    )}
                </section>
            </div>

            {showLeadModal && <LeadModal onSubmit={handleLeadSubmit} onClose={() => setShowLeadModal(false)} />}
        </>
    );
}
