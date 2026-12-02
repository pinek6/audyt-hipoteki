'use client';

import { useId, useState, type FormEvent } from 'react';
import { BellRing, CheckCircle2, Check } from 'lucide-react';
import { pl } from '@/i18n/pl';
import { MONITOR_SAVINGS_THRESHOLDS, type MonitorSavingsThreshold } from '@/lib/monitoring';

export interface MonitoringFormData {
    email: string;
    minNetSavings5y: MonitorSavingsThreshold;
    consentGiven: boolean;
}

interface MonitoringCardProps {
    monthsUntilFixedEnds: number | null;
    /** Resolves to an error message, or null on success. */
    onSubmit: (data: MonitoringFormData) => Promise<string | null>;
}

const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20';

export function MonitoringCard({ monthsUntilFixedEnds, onSubmit }: MonitoringCardProps) {
    const t = pl.monitoring;
    const emailId = useId();
    const thresholdId = useId();
    const [email, setEmail] = useState('');
    const [minNetSavings5y, setMinNetSavings5y] = useState<MonitoringFormData['minNetSavings5y']>(10000);
    const [consentGiven, setConsentGiven] = useState(false);
    const [isPending, setIsPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [subscribedEmail, setSubscribedEmail] = useState<string | null>(null);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setIsPending(true);
        const failure = await onSubmit({ email, minNetSavings5y, consentGiven });
        setIsPending(false);
        setError(failure);
        if (!failure) setSubscribedEmail(email.trim());
    }

    return (
        <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
            <div className="bg-gradient-to-br from-emerald-600 to-emerald-700 px-5 py-5 text-white sm:px-6">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-100">
                    <BellRing className="h-4 w-4" /> {t.eyebrow}
                </p>
                <h3 className="mt-1.5 text-xl font-extrabold leading-snug">{t.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-emerald-50">{t.intro}</p>
            </div>

            <div className="space-y-4 px-5 py-5 sm:px-6">
                <p className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">{t.betaNote}</p>
                <ul className="space-y-2 text-sm text-slate-700">
                    {t.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            {b}
                        </li>
                    ))}
                    {monthsUntilFixedEnds !== null && monthsUntilFixedEnds > 0 && (
                        <li className="flex items-start gap-2 font-medium text-slate-900">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            {t.fixedEndReminder(monthsUntilFixedEnds)}
                        </li>
                    )}
                </ul>

                {subscribedEmail ? (
                    <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900" role="status">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                        {t.success(subscribedEmail)}
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                            <div>
                                <label htmlFor={emailId} className="mb-1 block text-xs font-medium text-slate-700">
                                    {t.email}
                                </label>
                                <input
                                    id={emailId}
                                    type="email"
                                    required
                                    autoComplete="email"
                                    inputMode="email"
                                    placeholder={t.emailPlaceholder}
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label htmlFor={thresholdId} className="mb-1 block text-xs font-medium text-slate-700">
                                    {t.threshold}
                                </label>
                                <select
                                    id={thresholdId}
                                    value={minNetSavings5y}
                                    onChange={(e) =>
                                        setMinNetSavings5y(Number(e.target.value) as MonitoringFormData['minNetSavings5y'])
                                    }
                                    className={inputClass}
                                >
                                    {MONITOR_SAVINGS_THRESHOLDS.map((v) => (
                                        <option key={v} value={v}>
                                            {pl.format.pln(v)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-600">
                            <input
                                type="checkbox"
                                required
                                checked={consentGiven}
                                onChange={(e) => setConsentGiven(e.target.checked)}
                                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-600"
                            />
                            {t.consentText}
                        </label>
                        <p className="text-[11px] text-slate-500">
                            {pl.privacyNotice}
                            <a href="/polityka-prywatnosci" target="_blank" className="underline">
                                {pl.footerLinks.privacy}
                            </a>
                            .
                        </p>

                        {error && (
                            <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700" role="alert">
                                {error}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={isPending}
                            className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                        >
                            {isPending ? t.submitting : t.submit}
                        </button>
                    </form>
                )}
            </div>
        </section>
    );
}
