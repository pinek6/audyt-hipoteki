'use client';

import { useState } from 'react';
import { PhoneCall, TrendingDown } from 'lucide-react';
import { pl } from '@/i18n/pl';
import type { AuditView } from '@/lib/auditView';
import type { ScreenshotExtraction } from '@/lib/validation';
import {
    type ActionErrorCode,
    executeRefinanceAudit,
    submitPartnerLead,
    unlockAuditWithPromoCode,
} from '@/app/actions/auditActions';
import type { ScreenshotErrorCode } from '@/app/api/parse-screenshot/route';
import { LoanForm } from './LoanForm';
import { VerdictCard } from './VerdictCard';
import { OfferList } from './OfferList';
import { UnlockPanel } from './UnlockPanel';
import { LeadModal, type LeadFormData } from './LeadModal';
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
}

type ScreenshotResponse =
    | { success: true; data: ScreenshotExtraction }
    | { success: false; error: ScreenshotErrorCode };

const actionErrorMessage = (code: ActionErrorCode) => pl.actionErrors[code] ?? pl.unexpectedError;

export function AuditApp() {
    const [formValues, setFormValues] = useState<LoanFormValues>(DEFAULT_LOAN_FORM_VALUES);
    const [isParsingScreenshot, setIsParsingScreenshot] = useState(false);
    const [screenshotFeedback, setScreenshotFeedback] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [auditError, setAuditError] = useState<string | null>(null);
    const [session, setSession] = useState<AuditSession | null>(null);
    const [showLeadModal, setShowLeadModal] = useState(false);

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
        try {
            const res = await executeRefinanceAudit(toUserLoanInput(formValues));
            if (res.ok) {
                setSession(res.data);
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

    const audit = session?.audit;

    return (
        <>
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-8 lg:grid-cols-12">
                <section className="lg:col-span-5">
                    <LoanForm
                        values={formValues}
                        onChange={setFormValues}
                        onSubmit={handleRunAudit}
                        isSubmitting={isSubmitting}
                        isParsingScreenshot={isParsingScreenshot}
                        screenshotFeedback={screenshotFeedback}
                        onScreenshot={handleScreenshot}
                    />
                    {auditError && (
                        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                            {auditError}
                        </p>
                    )}
                </section>

                <section className="space-y-6 lg:col-span-7">
                    {!audit ? (
                        <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
                            <TrendingDown className="mb-3 h-12 w-12 text-emerald-500" />
                            <h3 className="text-lg font-semibold text-slate-800">{pl.emptyState.title}</h3>
                            <p className="mt-1 max-w-md text-sm text-slate-500">{pl.emptyState.body}</p>
                        </div>
                    ) : (
                        <>
                            <VerdictCard audit={audit} />
                            {audit.verdict !== 'SUBSIDY_BLOCKED' && (
                                <OfferList audit={audit}>
                                    <div className="space-y-3 border-t border-slate-100 pt-4">
                                        {!audit.isUnlocked && <UnlockPanel onUnlock={handleUnlock} />}
                                        <button
                                            type="button"
                                            onClick={() => setShowLeadModal(true)}
                                            className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-white py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50"
                                        >
                                            <PhoneCall className="h-4 w-4" />
                                            {pl.lead.cta}
                                        </button>
                                    </div>
                                </OfferList>
                            )}
                        </>
                    )}
                </section>
            </div>

            {showLeadModal && <LeadModal onSubmit={handleLeadSubmit} onClose={() => setShowLeadModal(false)} />}
        </>
    );
}
