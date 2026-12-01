'use client';

import type { ClipboardEvent } from 'react';
import { Calculator } from 'lucide-react';
import { pl } from '@/i18n/pl';
import { SUPPORTED_BANKS } from '@/lib/banks';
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

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const compactInputClass = 'w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs';
const labelClass = 'mb-1 block text-xs font-medium text-slate-600';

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

    const liveLtv = values.propertyValue > 0 ? (values.remainingPrincipal / values.propertyValue) * 100 : 0;
    const ltvColor = liveLtv <= 80 ? 'text-emerald-600' : liveLtv <= 90 ? 'text-amber-600' : 'text-red-600';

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
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Calculator className="h-5 w-5 text-emerald-600" />
                <h2 className="font-semibold text-slate-800">{t.title}</h2>
            </div>

            <ScreenshotDropzone isParsing={isParsingScreenshot} feedback={screenshotFeedback} onFile={onScreenshot} />

            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label className={labelClass}>{t.currentBank}</label>
                    <select
                        value={values.currentBank}
                        onChange={(e) => set('currentBank', e.target.value)}
                        className={inputClass}
                    >
                        {SUPPORTED_BANKS.map((bank) => (
                            <option key={bank}>{bank}</option>
                        ))}
                    </select>
                </div>
                <div>
                    <label className={labelClass}>{t.rateType}</label>
                    <select
                        value={values.currentRateType}
                        onChange={(e) => set('currentRateType', e.target.value as LoanFormValues['currentRateType'])}
                        className={inputClass}
                    >
                        <option value="FIXED">{t.rateTypeFixed}</option>
                        <option value="VARIABLE">{t.rateTypeVariable}</option>
                    </select>
                </div>
            </div>

            {values.currentRateType === 'FIXED' && (
                <div>
                    <label className={labelClass}>{t.fixedRateEndDate}</label>
                    <input
                        type="date"
                        value={values.fixedRateEndDate}
                        onChange={(e) => set('fixedRateEndDate', e.target.value)}
                        className={inputClass}
                    />
                </div>
            )}

            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label className={labelClass}>{t.remainingPrincipal}</label>
                    <input
                        type="number"
                        required
                        min={20000}
                        value={values.remainingPrincipal}
                        onChange={(e) => set('remainingPrincipal', Number(e.target.value))}
                        className={`${inputClass} font-medium`}
                    />
                </div>
                <div>
                    <label className={labelClass}>{t.remainingMonths}</label>
                    <input
                        type="number"
                        required
                        min={12}
                        max={420}
                        value={values.remainingMonths}
                        onChange={(e) => set('remainingMonths', Number(e.target.value))}
                        className={`${inputClass} font-medium`}
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label className={labelClass}>{t.interestRate}</label>
                    <input
                        type="number"
                        step="0.01"
                        required
                        min={1}
                        max={20}
                        value={values.currentInterestRatePct}
                        onChange={(e) => set('currentInterestRatePct', Number(e.target.value))}
                        className={`${inputClass} font-medium`}
                    />
                </div>
                <div>
                    <label className={labelClass}>{t.monthlyInsurance}</label>
                    <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={values.currentMonthlyInsurance}
                        onChange={(e) => set('currentMonthlyInsurance', Number(e.target.value))}
                        className={inputClass}
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label className={labelClass}>{t.propertyValue}</label>
                    <input
                        type="number"
                        required
                        min={50000}
                        value={values.propertyValue}
                        onChange={(e) => set('propertyValue', Number(e.target.value))}
                        className={inputClass}
                    />
                </div>
                <div>
                    <label className={labelClass}>{t.earlyRepaymentFee}</label>
                    <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={3}
                        value={values.currentEarlyRepaymentFeePct}
                        onChange={(e) => set('currentEarlyRepaymentFeePct', Number(e.target.value))}
                        className={inputClass}
                    />
                </div>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-600">{t.currentLtv}</span>
                <span className={`font-bold ${ltvColor}`}>
                    {liveLtv.toFixed(1)}% {liveLtv <= 80 ? t.bestOffersLtv : ''}
                </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
                <div>
                    <label className={labelClass}>{t.propertyType}</label>
                    <select
                        value={values.propertyType}
                        onChange={(e) => set('propertyType', e.target.value as LoanFormValues['propertyType'])}
                        className={compactInputClass}
                    >
                        <option value="APARTMENT">{t.propertyApartment}</option>
                        <option value="HOUSE">{t.propertyHouse}</option>
                    </select>
                </div>
                <div>
                    <label className={labelClass}>{t.netIncome}</label>
                    <input
                        type="number"
                        min={1000}
                        value={values.monthlyNetIncome}
                        onChange={(e) => set('monthlyNetIncome', Number(e.target.value))}
                        className={compactInputClass}
                    />
                </div>
                <div>
                    <label className={labelClass}>{t.oldestAge}</label>
                    <input
                        type="number"
                        min={18}
                        max={75}
                        value={values.oldestBorrowerAge}
                        onChange={(e) => set('oldestBorrowerAge', Number(e.target.value))}
                        className={compactInputClass}
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label className={labelClass}>{t.installmentType}</label>
                    <select
                        value={values.installmentType}
                        onChange={(e) => set('installmentType', e.target.value as LoanFormValues['installmentType'])}
                        className={compactInputClass}
                    >
                        <option value="EQUAL">{t.installmentEqual}</option>
                        <option value="DECREASING">{t.installmentDecreasing}</option>
                    </select>
                </div>
                <div>
                    <label className={labelClass}>{t.incomeSource}</label>
                    <select
                        value={values.incomeSource}
                        onChange={(e) => set('incomeSource', e.target.value as LoanFormValues['incomeSource'])}
                        className={compactInputClass}
                    >
                        <option value="UOP">{t.incomeUop}</option>
                        <option value="JDG">{t.incomeJdg}</option>
                    </select>
                </div>
            </div>

            <div className="space-y-2 pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                    <input
                        type="checkbox"
                        checked={values.isEcoHome}
                        onChange={(e) => set('isEcoHome', e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                    />
                    {t.ecoHome}
                </label>

                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-amber-800">
                    <input
                        type="checkbox"
                        checked={values.hasGovernmentSubsidies}
                        onChange={(e) => set('hasGovernmentSubsidies', e.target.checked)}
                        className="rounded border-amber-400 text-amber-600"
                    />
                    {t.subsidies}
                </label>
            </div>

            <button
                type="submit"
                disabled={isSubmitting || isParsingScreenshot}
                className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
            >
                {isSubmitting ? t.submitting : t.submit}
            </button>
        </form>
    );
}
