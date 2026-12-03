'use client';

import { useId, useState, type ClipboardEvent, type ReactNode } from 'react';
import { AlertTriangle, Calculator, ChevronDown, Info, SlidersHorizontal } from 'lucide-react';
import { pl } from '@/i18n/pl';
import { BANK_OPTIONS } from '@/lib/banks';
import { exampleFields, type ExampleField, type LoanFormField, type LoanFormValues } from './loanFormValues';
import { ScreenshotDropzone, type UploadFeedback } from './ScreenshotDropzone';

interface LoanFormProps {
    values: LoanFormValues;
    onChange: (values: LoanFormValues) => void;
    onSubmit: () => void;
    isSubmitting: boolean;
    isParsingScreenshot: boolean;
    screenshotFeedback: UploadFeedback | null;
    onScreenshot: (file: File) => void;
    /** Fields filled from the uploaded document — highlighted so the user checks them. */
    importedFields: ReadonlySet<LoanFormField>;
}

const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20';
/** Same control, marked as filled from the uploaded document. */
const importedInputClass =
    'w-full rounded-lg border-2 border-sky-400 bg-sky-50 px-3 py-[7px] text-sm text-slate-900 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20';

/** Same control, still holding the pre-filled example value. */
const exampleInputClass =
    'w-full rounded-lg border border-dashed border-amber-400 bg-amber-50/60 px-3 py-2 text-sm text-slate-500 transition focus:border-emerald-500 focus:text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20';

function ExampleTag() {
    return (
        <span className="hidden shrink-0 rounded bg-amber-100 px-1 py-px text-[10px] font-semibold uppercase tracking-wide text-amber-700 sm:inline">
            {pl.form.exampleTag}
        </span>
    );
}

/** Small tag next to the label of an imported field. */
function ImportedTag() {
    return (
        <span className="hidden shrink-0 rounded bg-sky-100 px-1 py-px text-[10px] font-semibold uppercase tracking-wide text-sky-700 sm:inline">
            {pl.form.importedTag}
        </span>
    );
}

/** Label + control. The hint sits behind an ⓘ icon (title + screen-reader text) to keep the form short. */
function Field({
    label,
    hint,
    imported = false,
    example = false,
    children,
}: {
    label: string;
    hint?: string;
    imported?: boolean;
    example?: boolean;
    children: (id: string, describedBy?: string) => ReactNode;
}) {
    const id = useId();
    const hintId = useId();
    return (
        <div className="min-w-0">
            <label htmlFor={id} className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-700">
                <span className="truncate">{label}</span>
                {hint && (
                    <span title={hint} className="cursor-help text-slate-400" aria-hidden="true">
                        <Info className="h-3.5 w-3.5" />
                    </span>
                )}
                {imported && <ImportedTag />}
                {example && <ExampleTag />}
            </label>
            {children(id, hint ? hintId : undefined)}
            {hint && (
                <span id={hintId} className="sr-only">
                    {hint}
                </span>
            )}
        </div>
    );
}

function Checkbox({
    checked,
    onChange,
    children,
    tone = 'default',
    imported = false,
}: {
    checked: boolean;
    onChange: (checked: boolean) => void;
    children: ReactNode;
    tone?: 'default' | 'warning';
    imported?: boolean;
}) {
    const box = imported
        ? 'border-2 border-sky-400 bg-sky-50 text-slate-800'
        : tone === 'warning'
          ? 'border-amber-200 bg-amber-50 text-amber-900'
          : 'border-slate-200 bg-white text-slate-700';
    return (
        <label className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs ${box}`}>
            <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
                className="h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-600"
            />
            <span className="flex-1">{children}</span>
            {imported && <ImportedTag />}
        </label>
    );
}

/** Titled group of fields inside the details panel. */
function DetailGroup({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
    return (
        <fieldset>
            <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {title}
                {hint && <span className="ml-1.5 font-normal normal-case tracking-normal text-slate-400">{hint}</span>}
            </legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{children}</div>
        </fieldset>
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
    importedFields,
}: LoanFormProps) {
    const t = pl.form;
    const imp = (key: LoanFormField) => importedFields.has(key);
    const examples = exampleFields(values);
    const ex = (key: ExampleField) => examples.has(key);
    const ic = (key: LoanFormField) =>
        imp(key) ? importedInputClass : examples.has(key as ExampleField) ? exampleInputClass : inputClass;
    // Submitting with the example loan amount asks for a second click first.
    const [confirmingExample, setConfirmingExample] = useState(false);
    const detailFields: LoanFormField[] = ['currentMarginPct', 'currentReferenceIndex', 'currentMonthlyInsurance', 'installmentType'];
    const importedInDetails = detailFields.filter(imp).length;
    const set = <K extends keyof LoanFormValues>(key: K, value: LoanFormValues[K]) => {
        setConfirmingExample(false);
        onChange({ ...values, [key]: value });
    };
    const num = (key: keyof LoanFormValues) => (e: { target: { value: string } }) =>
        set(key, Number(e.target.value) as never);

    const liveLtv = values.propertyValue > 0 ? (values.remainingPrincipal / values.propertyValue) * 100 : 0;
    const ltvTone =
        liveLtv <= 80 ? 'bg-emerald-50 text-emerald-700' : liveLtv <= 90 ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-700';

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
                if (ex('remainingPrincipal') && !confirmingExample) {
                    setConfirmingExample(true);
                    return;
                }
                setConfirmingExample(false);
                onSubmit();
            }}
            onPaste={handlePaste}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
        >
            <div className="mb-4 flex items-center gap-2">
                <Calculator className="h-5 w-5 text-emerald-600" />
                <h2 className="font-semibold text-slate-900">{t.title}</h2>
                <span className="hidden text-xs text-slate-500 md:inline">— {t.basicsHint}</span>
            </div>
            {examples.size > 0 && (
                <p className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {t.exampleBanner}
                </p>
            )}

            <div className="grid gap-4 lg:grid-cols-12">
                {/* Document / screenshot shortcut */}
                <div className="lg:col-span-3">
                    <ScreenshotDropzone isParsing={isParsingScreenshot} feedback={screenshotFeedback} onFile={onScreenshot} />
                </div>

                {/* Basics: enough for a verdict */}
                <fieldset className="grid content-start grid-cols-2 gap-x-3 gap-y-3 md:grid-cols-3 lg:col-span-9">
                    <legend className="sr-only">{t.basicsTitle}</legend>
                    <Field label={t.currentBank} imported={imp('currentBank')}>
                        {(id) => (
                            <select id={id} value={values.currentBank} onChange={(e) => set('currentBank', e.target.value)} className={ic('currentBank')}>
                                {BANK_OPTIONS.map((bank) => (
                                    <option key={bank.value} value={bank.value}>
                                        {bank.label}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                    <Field label={t.rateType} imported={imp('currentRateType')}>
                        {(id) => (
                            <select
                                id={id}
                                value={values.currentRateType}
                                onChange={(e) => set('currentRateType', e.target.value as LoanFormValues['currentRateType'])}
                                className={ic('currentRateType')}
                            >
                                <option value="FIXED">{t.rateTypeFixed}</option>
                                <option value="VARIABLE">{t.rateTypeVariable}</option>
                            </select>
                        )}
                    </Field>
                    <Field label={t.fixedRateEndDate} imported={imp('fixedRateEndDate')}>
                        {(id) => (
                            <input
                                id={id}
                                type="date"
                                disabled={values.currentRateType !== 'FIXED'}
                                value={values.currentRateType === 'FIXED' ? values.fixedRateEndDate : ''}
                                onChange={(e) => set('fixedRateEndDate', e.target.value)}
                                className={`${ic('fixedRateEndDate')} disabled:bg-slate-50 disabled:text-slate-400`}
                            />
                        )}
                    </Field>
                    <Field label={t.remainingPrincipal} imported={imp('remainingPrincipal')} example={ex('remainingPrincipal')}>
                        {(id) => (
                            <input id={id} type="number" inputMode="decimal" required min={20000} value={values.remainingPrincipal} onChange={num('remainingPrincipal')} className={ic('remainingPrincipal')} />
                        )}
                    </Field>
                    <Field label={t.remainingMonths} imported={imp('remainingMonths')} example={ex('remainingMonths')}>
                        {(id) => (
                            <input id={id} type="number" inputMode="numeric" required min={12} max={420} value={values.remainingMonths} onChange={num('remainingMonths')} className={ic('remainingMonths')} />
                        )}
                    </Field>
                    <Field label={t.interestRate} hint={t.hints.interestRate} imported={imp('currentInterestRatePct')} example={ex('currentInterestRatePct')}>
                        {(id, describedBy) => (
                            <input id={id} aria-describedby={describedBy} type="number" inputMode="decimal" step="0.01" required min={1} max={20} value={values.currentInterestRatePct} onChange={num('currentInterestRatePct')} className={ic('currentInterestRatePct')} />
                        )}
                    </Field>
                    <Field label={t.propertyValue} hint={t.hints.propertyValue} example={ex('propertyValue')}>
                        {(id, describedBy) => (
                            <input id={id} aria-describedby={describedBy} type="number" inputMode="decimal" required min={50000} value={values.propertyValue} onChange={num('propertyValue')} className={ic('propertyValue')} />
                        )}
                    </Field>
                    <div className="flex min-w-0 flex-col justify-end">
                        <div className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${ltvTone}`}>
                            <span>{t.currentLtv}</span>
                            <span className="font-bold">{liveLtv.toFixed(1)}%</span>
                        </div>
                    </div>
                    <div className="col-span-2 flex flex-col justify-end md:col-span-1">
                        <Checkbox tone="warning" imported={imp('hasGovernmentSubsidies')} checked={values.hasGovernmentSubsidies} onChange={(v) => set('hasGovernmentSubsidies', v)}>
                            {t.subsidiesShort}
                        </Checkbox>
                    </div>
                </fieldset>
            </div>

            <div className="mt-4 grid gap-3 lg:grid-cols-12 lg:items-start">
                {/* Details: refine the result */}
                <details
                    open={importedInDetails > 0 || undefined}
                    className="group rounded-xl border border-slate-200 bg-slate-50/60 lg:col-span-9"
                >
                    <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
                        <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-500" />
                        <span className="flex-1 text-sm">
                            <span className="font-semibold text-slate-800">{t.detailsTitle}</span>
                            <span className="ml-2 hidden text-xs text-slate-500 sm:inline">{t.detailsHint}</span>
                            {importedInDetails > 0 && (
                                <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                                    {t.importedInDetails(importedInDetails)}
                                </span>
                            )}
                        </span>
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
                    </summary>

                    <div className="space-y-4 border-t border-slate-200 px-4 pb-4 pt-3">
                        {/* 1. The current loan: what drives its cost after today. */}
                        <DetailGroup title={t.groups.loan}>
                            <Field label={t.currentMargin} hint={t.hints.currentMargin} imported={imp('currentMarginPct')}>
                                {(id, describedBy) => (
                                    <input
                                        id={id}
                                        aria-describedby={describedBy}
                                        type="text"
                                        inputMode="decimal"
                                        placeholder={t.currentMarginPlaceholder}
                                        value={values.currentMarginPct}
                                        onChange={(e) => set('currentMarginPct', e.target.value.replace(/[^0-9.,]/g, ''))}
                                        className={ic('currentMarginPct')}
                                    />
                                )}
                            </Field>
                            <Field label={t.referenceIndex} imported={imp('currentReferenceIndex')}>
                                {(id) => (
                                    <select
                                        id={id}
                                        value={values.currentReferenceIndex}
                                        onChange={(e) => set('currentReferenceIndex', e.target.value as LoanFormValues['currentReferenceIndex'])}
                                        className={ic('currentReferenceIndex')}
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
                            <Field label={t.installmentType} imported={imp('installmentType')}>
                                {(id) => (
                                    <select id={id} value={values.installmentType} onChange={(e) => set('installmentType', e.target.value as LoanFormValues['installmentType'])} className={ic('installmentType')}>
                                        <option value="EQUAL">{t.installmentEqual}</option>
                                        <option value="DECREASING">{t.installmentDecreasing}</option>
                                    </select>
                                )}
                            </Field>
                            <Field label={t.earlyRepaymentFee} hint={t.hints.earlyRepaymentFee}>
                                {(id, describedBy) => (
                                    <input id={id} aria-describedby={describedBy} type="number" inputMode="decimal" step="0.1" min={0} max={5} value={values.currentEarlyRepaymentFeePct} onChange={num('currentEarlyRepaymentFeePct')} className={inputClass} />
                                )}
                            </Field>
                            <Field label={t.monthlyOverpayment} hint={t.hints.monthlyOverpayment}>
                                {(id, describedBy) => (
                                    <input id={id} aria-describedby={describedBy} type="number" inputMode="decimal" min={0} step="1" value={values.monthlyOverpayment} onChange={num('monthlyOverpayment')} className={inputClass} />
                                )}
                            </Field>
                        </DetailGroup>

                        {/* 2. Insurance required by the current bank. */}
                        <DetailGroup title={t.groups.insurance}>
                            <Field label={t.insuranceMode} hint={t.hints.insuranceMode}>
                                {(id, describedBy) => (
                                    <select
                                        id={id}
                                        aria-describedby={describedBy}
                                        value={values.insuranceMode}
                                        onChange={(e) => set('insuranceMode', e.target.value as LoanFormValues['insuranceMode'])}
                                        className={inputClass}
                                    >
                                        <option value="AMOUNT">{t.insuranceModeAmount}</option>
                                        <option value="BALANCE_PCT">{t.insuranceModePct}</option>
                                    </select>
                                )}
                            </Field>
                            <Field label={t.monthlyInsurance} hint={t.hints.monthlyInsurance} imported={imp('currentMonthlyInsurance')}>
                                {(id, describedBy) => (
                                    <input id={id} aria-describedby={describedBy} type="number" inputMode="decimal" min={0} step="0.01" value={values.currentMonthlyInsurance} onChange={num('currentMonthlyInsurance')} className={ic('currentMonthlyInsurance')} />
                                )}
                            </Field>
                            {values.insuranceMode === 'BALANCE_PCT' && (
                                <>
                                    <Field label={t.insurancePct} hint={t.hints.insurancePct}>
                                        {(id, describedBy) => (
                                            <input
                                                id={id}
                                                aria-describedby={describedBy}
                                                type="text"
                                                inputMode="decimal"
                                                placeholder={t.insurancePctPlaceholder}
                                                value={values.insurancePct}
                                                onChange={(e) => set('insurancePct', e.target.value.replace(/[^0-9.,]/g, ''))}
                                                className={inputClass}
                                            />
                                        )}
                                    </Field>
                                    <Field label={t.insuranceRecalc} hint={t.hints.insuranceRecalc}>
                                        {(id, describedBy) => (
                                            <select
                                                id={id}
                                                aria-describedby={describedBy}
                                                value={values.insuranceRecalcMonth}
                                                onChange={(e) => set('insuranceRecalcMonth', Number(e.target.value))}
                                                className={inputClass}
                                            >
                                                <option value={0}>{t.insuranceRecalcMonthly}</option>
                                                {t.months.map((name, i) => (
                                                    <option key={name} value={i + 1}>
                                                        {t.insuranceRecalcYearly(name)}
                                                    </option>
                                                ))}
                                            </select>
                                        )}
                                    </Field>
                                </>
                            )}
                        </DetailGroup>

                        {/* 3. Borrower and property: used only to check banks' eligibility rules. */}
                        <DetailGroup title={t.groups.borrower} hint={t.groups.borrowerHint}>
                            <Field label={t.propertyType}>
                                {(id) => (
                                    <select id={id} value={values.propertyType} onChange={(e) => set('propertyType', e.target.value as LoanFormValues['propertyType'])} className={inputClass}>
                                        <option value="APARTMENT">{t.propertyApartment}</option>
                                        <option value="HOUSE">{t.propertyHouse}</option>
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
                                {(id, describedBy) => (
                                    <input id={id} aria-describedby={describedBy} type="number" inputMode="numeric" min={18} max={75} value={values.oldestBorrowerAge} onChange={num('oldestBorrowerAge')} className={inputClass} />
                                )}
                            </Field>
                            <div className="col-span-2 flex flex-col justify-end md:col-span-4">
                                <Checkbox checked={values.isEcoHome} onChange={(v) => set('isEcoHome', v)}>
                                    {t.ecoHome}
                                </Checkbox>
                            </div>
                        </DetailGroup>
                    </div>
                </details>

                <div className="lg:col-span-3">
                {confirmingExample && (
                    <p role="alert" className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        {t.exampleConfirm(values.remainingPrincipal.toLocaleString('pl-PL') + ' zł')}
                    </p>
                )}
                <button
                    type="submit"
                    disabled={isSubmitting || isParsingScreenshot}
                    className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:opacity-50"
                >
                    {isSubmitting ? t.submitting : confirmingExample ? t.exampleConfirmButton : t.submit}
                </button>
                </div>
            </div>
        </form>
    );
}
