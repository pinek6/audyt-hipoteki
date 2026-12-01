'use client';

import { useId, useState, type FormEvent } from 'react';
import { CheckCircle2, MessageSquarePlus } from 'lucide-react';
import { pl } from '@/i18n/pl';
import { BANK_OPTIONS } from '@/lib/banks';

export interface OfferFeedbackData {
    bankName: string;
    offeredRatePct: number;
    fixedPeriodYears: 0 | 5 | 7 | 10;
    marginPct?: number;
    commissionPct?: number;
    comment?: string;
}

interface OfferFeedbackCardProps {
    /** Resolves to an error message, or null on success. */
    onSubmit: (data: OfferFeedbackData) => Promise<string | null>;
}

const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20';
const labelClass = 'mb-1 block text-xs font-medium text-slate-700';

function parsePct(value: string): number | undefined {
    const n = Number(value.replace(',', '.'));
    return value.trim() !== '' && Number.isFinite(n) ? n : undefined;
}

/** Collapsed by default: a secondary action that helps calibrate bank_offers with real offers. */
export function OfferFeedbackCard({ onSubmit }: OfferFeedbackCardProps) {
    const t = pl.feedback;
    const ids = { bank: useId(), rate: useId(), period: useId(), margin: useId(), commission: useId(), comment: useId() };
    const [bankName, setBankName] = useState<string>(BANK_OPTIONS[0].value);
    const [rate, setRate] = useState('');
    const [fixedPeriodYears, setFixedPeriodYears] = useState<OfferFeedbackData['fixedPeriodYears']>(5);
    const [margin, setMargin] = useState('');
    const [commission, setCommission] = useState('');
    const [comment, setComment] = useState('');
    const [isPending, setIsPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState(false);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const offeredRatePct = parsePct(rate);
        if (offeredRatePct === undefined) return;
        setIsPending(true);
        const failure = await onSubmit({
            bankName,
            offeredRatePct,
            fixedPeriodYears,
            marginPct: parsePct(margin),
            commissionPct: parsePct(commission),
            comment: comment.trim() || undefined,
        });
        setIsPending(false);
        setError(failure);
        if (!failure) setSent(true);
    }

    return (
        <details className="group rounded-2xl border border-slate-200 bg-white shadow-sm">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
                <MessageSquarePlus className="h-5 w-5 shrink-0 text-slate-500" />
                <span className="flex-1">
                    <span className="block text-sm font-semibold text-slate-900">{t.title}</span>
                    <span className="block text-xs text-slate-500">{t.intro}</span>
                </span>
            </summary>

            <div className="border-t border-slate-100 px-5 py-4 sm:px-6">
                {sent ? (
                    <p className="flex items-center gap-2 text-sm text-emerald-800" role="status">
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" /> {t.thanks}
                    </p>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="col-span-2 sm:col-span-1">
                                <label htmlFor={ids.bank} className={labelClass}>{t.bank}</label>
                                <select id={ids.bank} value={bankName} onChange={(e) => setBankName(e.target.value)} className={inputClass}>
                                    {BANK_OPTIONS.map((b) => (
                                        <option key={b.value} value={b.value}>{b.label}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor={ids.rate} className={labelClass}>{t.rate}</label>
                                <input id={ids.rate} type="text" inputMode="decimal" required placeholder="np. 5,79" value={rate} onChange={(e) => setRate(e.target.value)} className={inputClass} />
                            </div>
                            <div>
                                <label htmlFor={ids.period} className={labelClass}>{t.fixedPeriod}</label>
                                <select
                                    id={ids.period}
                                    value={fixedPeriodYears}
                                    onChange={(e) => setFixedPeriodYears(Number(e.target.value) as OfferFeedbackData['fixedPeriodYears'])}
                                    className={inputClass}
                                >
                                    {([5, 7, 10, 0] as const).map((y) => (
                                        <option key={y} value={y}>{t.fixedPeriods[y]}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor={ids.margin} className={labelClass}>{t.margin}</label>
                                <input id={ids.margin} type="text" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} className={inputClass} />
                            </div>
                            <div>
                                <label htmlFor={ids.commission} className={labelClass}>{t.commission}</label>
                                <input id={ids.commission} type="text" inputMode="decimal" value={commission} onChange={(e) => setCommission(e.target.value)} className={inputClass} />
                            </div>
                        </div>
                        <div>
                            <label htmlFor={ids.comment} className={labelClass}>{t.comment}</label>
                            <textarea id={ids.comment} maxLength={500} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} className={inputClass} />
                        </div>
                        {error && <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700" role="alert">{error}</p>}
                        <button
                            type="submit"
                            disabled={isPending}
                            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                        >
                            {t.submit}
                        </button>
                    </form>
                )}
            </div>
        </details>
    );
}
