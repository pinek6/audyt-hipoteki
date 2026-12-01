'use client';

import { useId, type ClipboardEvent, type ReactNode } from 'react';
import { Calculator, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { pl } from '@/i18n/pl';
import { BANK_OPTIONS } from '@/lib/banks';
import type { LoanFormValues } from './loanFormValues';
import { ScreenshotDropzone } from './ScreenshotDropzone';

interface LoanFormProps {
    values: LoanFormValues;
    onChange: (values: LoanFormValues) => void;
    onSubmit: () => void;
    isSubmitting: boolean;
    isParsingScreenshot: boolean;
    screenshotFeedback: string | null;
    onScreenshot: (file: File) => void;
}

const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20';

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
    const id = useId();
    return (
        <div>
            <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-700">
                {label}
            </label>
            {children(id)}
            {hint && <p className="mt-1 text-[11px] leading-snug text-slate-500">{hint}</p>}
        </div>
    );
}

function Checkbox({
    checked,
    onChange,
    children,
    tone = 'default',
}: {
    checked: boolean;
    onChange: (checked: boolean) => void;
    children: ReactNode;
    tone?: 'default' | 'warning';
}) {
    const box =
        tone === 'warning'
            ? 'border-amber-200 bg-amber-50 text-amber-900'
            : 'border-slate-200 bg-white text-slate-700';
    return (
        <label className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs ${box}`}>
            <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-600"
            />
            <span>{children}</span>
        </label>
    );
}

export function LoanForm({
    values,
    onChange,
    onSubmit,
    isSubmitting,
    isParsingScreenshot,
    screenshotFeedback,
    onScreenshot,
}: LoanFormProps) {
    const t = pl.form;
    const set = <K extends keyof LoanFormValues>(key: K, value: LoanFormValues[K]) =>
        onChange({ ...values, [key]: value });
    const num = (key: keyof LoanFormValues) => (e: { target: { value: string } }) =>
        set(key, Number(e.target.value) as never);

    const liveLtv = values.propertyValue > 0 ? (values.remainingPrincipal / values.propertyValue) * 100 : 0;
    const ltvTone =
        liveLtv <= 80
            ? 'bg-emerald-50 text-emerald-700'
            : liveLtv <= 90
              ? 'bg-amber-50 text-amber-700'
              : 'bg-red-50 text-red-700';

    function handlePaste(e: ClipboardEvent) {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of Array.from(items)) {
            if (item.type.startsWith('image/')) {
                const file = item.getAsFile();
                if (file) {
                    e.preventDefault();
                    onScreenshot(file);
                    return;
                }
            }
        }
    }

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit();
            }}
            onPaste={handlePaste}
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
            <div className="flex items-center gap-2">
                <Calculator className="h-5 w-5 text-emerald-600" />
                <h2 className="font-semibold text-slate-900">{t.title}</h2>
            </div>

            <ScreenshotDropzone isParsing={isParsingScreenshot} feedback={screenshotFeedback} onFile={onScreenshot} />

            <div className="flex items-center gap-3 text-[11px] uppercase tracking-wide text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                {t.or}
                <span className="h-px flex-1 bg-slate-200" />
            </div>

            {/* Basics: enough for a verdict */}
            <fieldset className="space-y-3">
                <legend className="mb-1 text-sm font-semibold text-slate-800">{t.basicsTitle}</legend>
                <p className="-mt-1 text-[11px] text-slate-500">{t.basicsHint}</p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label={t.currentBank}>
                        {(id) => (
                            <select id={id} value={values.currentBank} onChange={(e) => set('currentBank', e.target.value)} className={inputClass}>
                                {BANK_OPTIONS.map((bank) => (
                                    <option key={bank.value} value={bank.value}>
                                        {bank.label}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                    <Field label={t.rateType}>
                        {(id) => (
                            <select
                                id={id}
                                value={values.currentRateType}
                                onChange={(e) => set('currentRateType', e.target.value as LoanFormValues['currentRateType'])}
                                className={inputClass}
                            >
                                <option value="FIXED">{t.rateTypeFixed}</option>
                                <option value="VARIABLE">{t.rateTypeVariable}</option>
                            </select>
                        )}
                    </Field>
                </div>

                {values.currentRateType === 'FIXED' && (
                    <Field label={t.fixedRateEndDate}>
                        {(id) => (
                            <input id={id} type="date" value={values.fixedRateEndDate} onChange={(e) => set('fixedRateEndDate', e.target.value)} className={inputClass} />
                        )}
                    </Field>
                )}

                <div className="grid grid-cols-2 gap-3">
                    <Field label={t.remainingPrincipal}>
                        {(id) => (
                            <input id={id} type="number" inputMode="decimal" required min={20000} value={values.remainingPrincipal} onChange={num('remainingPrincipal')} className={inputClass} />
                        )}
                    </Field>
                    <Field label={t.remainingMonths}>
                        {(id) => (
                            <input id={id} type="number" inputMode="numeric" required min={12} max={420} value={values.remainingMonths} onChange={num('remainingMonths')} className={inputClass} />
                        )}
                    </Field>
                    <Field label={t.interestRate} hint={t.hints.interestRate}>
                        {(id) => (
                            <input id={id} type="number" inputMode="decimal" step="0.01" required min={1} max={20} value={values.currentInterestRatePct} onChange={num('currentInterestRatePct')} className={inputClass} />
                        )}
                    </Field>
                    <Field label={t.propertyValue} hint={t.hints.propertyValue}>
                        {(id) => (
                            <input id={id} type="number" inputMode="decimal" required min={50000} value={values.propertyValue} onChange={num('propertyValue')} className={inputClass} />
                        )}
                    </Field>
                </div>

                <div className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${ltvTone}`}>
                    <span>{t.currentLtv}</span>
                    <span className="font-bold">
                        {liveLtv.toFixed(1)}% {liveLtv <= 80 ? t.bestOffersLtv : ''}
                    </span>
                </div>

                <Checkbox tone="warning" checked={values.hasGovernmentSubsidies} onChange={(v) => set('hasGovernmentSubsidies', v)}>
                    {t.subsidies}
                </Checkbox>
            </fieldset>

            {/* Details: refine the result */}
            <details className="group rounded-xl border border-slate-200 bg-slate-50/60">
                <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3 [&::-webkit-details-marker]:hidden">
                    <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-500" />
                    <span className="flex-1">
                        <span className="block text-sm font-semibold text-slate-800">{t.detailsTitle}</span>
                        <span className="block text-[11px] text-slate-500">{t.detailsHint}</span>
                    </span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
                </summary>

                <div className="space-y-3 border-t border-slate-200 px-4 pb-4 pt-3">
                    <div className="grid grid-cols-2 gap-3">
                        <Field label={t.currentMargin} hint={t.hints.currentMargin}>
                            {(id) => (
                                <input
                                    id={id}
                                    type="text"
                                    inputMode="decimal"
                                    placeholder={t.currentMarginPlaceholder}
                                    value={values.currentMarginPct}
                                    onChange={(e) => set('currentMarginPct', e.target.value.replace(/[^0-9.,]/g, ''))}
                                    className={inputClass}
                                />
                            )}
                        </Field>
                        <Field label={t.referenceIndex}>
                            {(id) => (
                                <select
                                    id={id}
                                    value={values.currentReferenceIndex}
                                    onChange={(e) => set('currentReferenceIndex', e.target.value as LoanFormValues['currentReferenceIndex'])}
                                    className={inputClass}
                                >
                                    <option value="">{t.referenceIndexUnknown}</option>
                                    {(Object.keys(t.referenceIndices) as (keyof typeof t.referenceIndices)[]).map((k) => (
                                        <option key={k} value={k}>
                                            {t.referenceIndices[k]}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </Field>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <Field label={t.monthlyInsurance} hint={t.hints.monthlyInsurance}>
                            {(id) => (
                                <input id={id} type="number" inputMode="decimal" min={0} step="0.01" value={values.currentMonthlyInsurance} onChange={num('currentMonthlyInsurance')} className={inputClass} />
                            )}
                        </Field>
                        <Field label={t.earlyRepaymentFee} hint={t.hints.earlyRepaymentFee}>
                            {(id) => (
                                <input id={id} type="number" inputMode="decimal" step="0.1" min={0} max={5} value={values.currentEarlyRepaymentFeePct} onChange={num('currentEarlyRepaymentFeePct')} className={inputClass} />
                            )}
                        </Field>
                        <Field label={t.propertyType}>
                            {(id) => (
                                <select id={id} value={values.propertyType} onChange={(e) => set('propertyType', e.target.value as LoanFormValues['propertyType'])} className={inputClass}>
                                    <option value="APARTMENT">{t.propertyApartment}</option>
                                    <option value="HOUSE">{t.propertyHouse}</option>
                                </select>
                            )}
                        </Field>
                        <Field label={t.installmentType}>
                            {(id) => (
                                <select id={id} value={values.installmentType} onChange={(e) => set('installmentType', e.target.value as LoanFormValues['installmentType'])} className={inputClass}>
                                    <option value="EQUAL">{t.installmentEqual}</option>
                                    <option value="DECREASING">{t.installmentDecreasing}</option>
                                </select>
                            )}
                        </Field>
                        <Field label={t.netIncome}>
                            {(id) => (
                                <input id={id} type="number" inputMode="decimal" min={1000} value={values.monthlyNetIncome} onChange={num('monthlyNetIncome')} className={inputClass} />
                            )}
                        </Field>
                        <Field label={t.incomeSource}>
                            {(id) => (
                                <select id={id} value={values.incomeSource} onChange={(e) => set('incomeSource', e.target.value as LoanFormValues['incomeSource'])} className={inputClass}>
                                    <option value="UOP">{t.incomeUop}</option>
                                    <option value="JDG">{t.incomeJdg}</option>
                                </select>
                            )}
                        </Field>
                        <Field label={t.oldestAge} hint={t.hints.oldestAge}>
                            {(id) => (
                                <input id={id} type="number" inputMode="numeric" min={18} max={75} value={values.oldestBorrowerAge} onChange={num('oldestBorrowerAge')} className={inputClass} />
                            )}
                        </Field>
                    </div>

                    <Checkbox checked={values.isEcoHome} onChange={(v) => set('isEcoHome', v)}>
                        {t.ecoHome}
                    </Checkbox>
                </div>
            </details>

            <button
                type="submit"
                disabled={isSubmitting || isParsingScreenshot}
                className="w-full rounded-xl bg-emerald-600 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:opacity-50"
            >
                {isSubmitting ? t.submitting : t.submit}
            </button>
        </form>
    );
}
