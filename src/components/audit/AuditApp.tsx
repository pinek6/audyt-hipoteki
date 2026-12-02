'use client';

import { useRef, useState } from 'react';
import { Calculator, ChevronDown, Pencil, PhoneCall, RefreshCw } from 'lucide-react';
import { pl } from '@/i18n/pl';
import { LEADS_ENABLED } from '@/lib/legal';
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
import type { UploadFeedback } from './ScreenshotDropzone';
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
    extractedFields,
    type LoanFormField,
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
        <ol className="grid gap-3 sm:grid-cols-3">
            {pl.howItWorks.map((step, idx) => (
                <li key={step.title} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                        {idx + 1}
                    </span>
                    <span>
                        <span className="block text-xs font-semibold text-slate-800">{step.title}</span>
                        <span className="block text-[11px] leading-snug text-slate-500">{step.body}</span>
                    </span>
                </li>
            ))}
        </ol>
    );
}

/** Collapsed form after an audit: one line with the key inputs and an edit button. */
function LoanSummaryBar({ values, onEdit }: { values: LoanFormValues; onEdit: () => void }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <span className="flex min-w-0 items-center gap-2 text-sm text-slate-700">
                <Calculator className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">
                    {pl.form.summary(values.remainingPrincipal, values.currentInterestRatePct, values.remainingMonths, values.currentBank)}
                </span>
            </span>
            <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
                <Pencil className="h-3.5 w-3.5" /> {pl.form.edit}
            </button>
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
    /** Fields filled from the uploaded document; cleared per field once the user edits it. */
    const [importedFields, setImportedFields] = useState<ReadonlySet<LoanFormField>>(new Set());
    const [screenshotFeedback, setScreenshotFeedback] = useState<UploadFeedback | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [auditError, setAuditError] = useState<string | null>(null);
    const [session, setSession] = useState<AuditSession | null>(null);
    const [showLeadModal, setShowLeadModal] = useState(false);
    /** After an audit the form collapses to a summary bar; this re-opens it. */
    const [isEditing, setIsEditing] = useState(false);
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
                setScreenshotFeedback({ text: pl.screenshot.errors[json.error] ?? pl.screenshot.genericError, isError: true });
                return;
            }
            const fields = extractedFields(json.data);
            if (fields.size === 0) {
                // Not a loan document (or nothing readable): say so without describing the file.
                setScreenshotFeedback({ text: pl.screenshot.noLoanDetails, isError: true });
                return;
            }
            setFormValues((current) => applyScreenshotExtraction(current, json.data));
            setImportedFields(fields);
            // Short, factual summary built from what was actually filled in (not the model's free text).
            setScreenshotFeedback({ text: pl.screenshot.imported([...fields].map((f) => pl.screenshot.fieldNames[f])), isError: false });
        } catch {
            setScreenshotFeedback({ text: pl.screenshot.genericError, isError: true });
        } finally {
            setIsParsingScreenshot(false);
        }
    }

    function handleFormChange(next: LoanFormValues) {
        const edited = [...importedFields].filter((k) => next[k] !== formValues[k]);
        if (edited.length > 0) setImportedFields(new Set([...importedFields].filter((k) => !edited.includes(k))));
        setFormValues(next);
    }

    async function handleRunAudit() {
        setIsSubmitting(true);
        setAuditError(null);
        try {
            const input = toUserLoanInput(formValues);
            const res = await executeRefinanceAudit(input);
            if (res.ok) {
                setSession({ ...res.data, input, values: formValues });
                // The form collapses to one line, so the results start right at the top of the page.
                setIsEditing(false);
                requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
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
    const showForm = !session || isEditing;
    const switchingPays = audit?.verdict === 'STRONGLY_RECOMMENDED' || audit?.verdict === 'WORTH_CONSIDERING';

    return (
        <>
            <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:py-6">
                {showForm ? (
                    <div className="space-y-2">
                        {session && (
                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => setIsEditing(false)}
                                    className="text-xs font-medium text-slate-500 hover:text-slate-800"
                                >
                                    {pl.form.hideForm}
                                </button>
                            </div>
                        )}
                        <LoanForm
                            values={formValues}
                            onChange={handleFormChange}
                            importedFields={importedFields}
                            onSubmit={handleRunAudit}
                            isSubmitting={isSubmitting}
                            isParsingScreenshot={isParsingScreenshot}
                            screenshotFeedback={screenshotFeedback}
                            onScreenshot={handleScreenshot}
                        />
                    </div>
                ) : (
                    <LoanSummaryBar values={session.values} onEdit={() => setIsEditing(true)} />
                )}

                <section ref={resultsRef} className="min-w-0 scroll-mt-4 space-y-5" aria-live="polite">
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

                            {audit.verdict === 'SUBSIDY_BLOCKED' ? (
                                <VerdictCard audit={audit} />
                            ) : (
                                <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
                                    {/* Left: the verdict and the numbers behind it. */}
                                    <div className="min-w-0 space-y-5 lg:col-span-7">
                                        <VerdictCard audit={audit} />
                                        {/* The PDF is part of the paid report: right under the verdict on phones... */}
                                        {audit.isUnlocked && (
                                            <div className="lg:hidden">
                                                <ReportDownloadButton auditId={session.auditId} accessToken={session.accessToken} />
                                            </div>
                                        )}
                                        {switchingPays && (
                                            <ComparisonPanel
                                                audit={audit}
                                                currentInterestRate={session.input.currentInterestRate}
                                                currentRemainingMonths={session.input.remainingMonths}
                                            />
                                        )}
                                        {audit.verdict === 'NOT_WORTH_IT' && audit.offerTeasers.length > 0 && (
                                            <details className="group rounded-2xl border border-slate-200 bg-white shadow-sm">
                                                <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
                                                    <span className="flex-1">
                                                        <span className="block text-sm font-semibold text-slate-900">{pl.monitoring.details}</span>
                                                        <span className="block text-xs text-slate-500">{pl.monitoring.detailsHint}</span>
                                                    </span>
                                                    <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180" />
                                                </summary>
                                                <div className="space-y-5 border-t border-slate-100 p-3 sm:p-4">
                                                    <ComparisonPanel
                                                        audit={audit}
                                                        currentInterestRate={session.input.currentInterestRate}
                                                        currentRemainingMonths={session.input.remainingMonths}
                                                    />
                                                    <OfferList audit={audit} />
                                                </div>
                                            </details>
                                        )}
                                    </div>

                                    {/* Right: what to do next. */}
                                    <div className="min-w-0 space-y-5 lg:col-span-5">
                                        {/* ...and at the top of the action column on desktop. */}
                                        {audit.isUnlocked && (
                                            <div className="hidden lg:block">
                                                <ReportDownloadButton auditId={session.auditId} accessToken={session.accessToken} />
                                            </div>
                                        )}
                                        {switchingPays && (
                                            <OfferList audit={audit}>
                                                <div className="space-y-3 border-t border-slate-100 pt-4">
                                                    {!audit.isUnlocked && <UnlockPanel onUnlock={handleUnlock} />}
                                                    {LEADS_ENABLED && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowLeadModal(true)}
                                                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-white px-3 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50"
                                                    >
                                                        <PhoneCall className="h-4 w-4 shrink-0" />
                                                        {pl.lead.cta}
                                                    </button>
                                                    )}
                                                </div>
                                            </OfferList>
                                        )}
                                        {audit.verdict === 'NOT_WORTH_IT' && (
                                            <>
                                                {/* Not worth it today: the next step is monitoring, not buying a report. */}
                                                <MonitoringCard
                                                    monthsUntilFixedEnds={audit.monthsUntilFixedEnds}
                                                    onSubmit={handleMonitorSubmit}
                                                />
                                                {LEADS_ENABLED && (
                                                <button
                                                    type="button"
                                                    onClick={() => setShowLeadModal(true)}
                                                    className="flex w-full items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 underline-offset-2 hover:text-emerald-700 hover:underline"
                                                >
                                                    <PhoneCall className="h-3.5 w-3.5 shrink-0" />
                                                    {pl.monitoring.expertLink}
                                                </button>
                                                )}
                                            </>
                                        )}
                                        <OfferFeedbackCard onSubmit={handleFeedbackSubmit} />
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </section>
            </div>

            {LEADS_ENABLED && showLeadModal && <LeadModal onSubmit={handleLeadSubmit} onClose={() => setShowLeadModal(false)} />}
        </>
    );
}
