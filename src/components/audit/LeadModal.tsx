'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { pl } from '@/i18n/pl';

export interface LeadFormData {
    userName: string;
    userPhone: string;
    preferredContactTime: string;
    consentGiven: boolean;
    phoneConsentGiven: boolean;
}

interface LeadModalProps {
    onSubmit: (data: LeadFormData) => Promise<string | null>;
    onClose: () => void;
}

const CLOSE_AFTER_SUCCESS_MS = 1800;
const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const labelClass = 'mb-1 block text-xs font-medium text-slate-700';

/** `onSubmit` resolves to an error message, or null on success. */
export function LeadModal({ onSubmit, onClose }: LeadModalProps) {
    const t = pl.leadModal;
    const [userName, setUserName] = useState('');
    const [userPhone, setUserPhone] = useState('');
    const [preferredContactTime, setPreferredContactTime] = useState(t.contactTimes[2]);
    const [consentGiven, setConsentGiven] = useState(false);
    const [phoneConsentGiven, setPhoneConsentGiven] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState(false);
    const [isPending, setIsPending] = useState(false);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setIsPending(true);
        const failure = await onSubmit({ userName, userPhone, preferredContactTime, consentGiven, phoneConsentGiven });
        setIsPending(false);
        setError(failure);
        if (!failure) {
            setSent(true);
            setTimeout(onClose, CLOSE_AFTER_SUCCESS_MS);
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <form onSubmit={handleSubmit} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
                <h3 className="text-lg font-bold text-slate-900">{t.title}</h3>
                <p className="text-xs text-slate-600">{t.intro}</p>

                <div>
                    <label className={labelClass}>{t.name}</label>
                    <input
                        type="text"
                        required
                        minLength={2}
                        value={userName}
                        onChange={(e) => setUserName(e.target.value)}
                        className={inputClass}
                    />
                </div>

                <div>
                    <label className={labelClass}>{t.phone}</label>
                    <input
                        type="tel"
                        required
                        placeholder={t.phonePlaceholder}
                        value={userPhone}
                        onChange={(e) => setUserPhone(e.target.value)}
                        className={inputClass}
                    />
                </div>

                <div>
                    <label className={labelClass}>{t.contactTime}</label>
                    <select
                        value={preferredContactTime}
                        onChange={(e) => setPreferredContactTime(e.target.value)}
                        className={inputClass}
                    >
                        {t.contactTimes.map((slot) => (
                            <option key={slot}>{slot}</option>
                        ))}
                    </select>
                </div>

                <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-600">
                    <input
                        type="checkbox"
                        required
                        checked={consentGiven}
                        onChange={(e) => setConsentGiven(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300"
                    />
                    {t.consentText}
                </label>

                <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-600">
                    <input
                        type="checkbox"
                        required
                        checked={phoneConsentGiven}
                        onChange={(e) => setPhoneConsentGiven(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300"
                    />
                    {t.phoneConsentText}
                </label>
                <p className="text-[11px] text-slate-500">
                    {t.withdrawalNote} {pl.privacyNotice}
                    <a href="/polityka-prywatnosci" target="_blank" className="underline">
                        {pl.footerLinks.privacy}
                    </a>
                    .
                </p>

                {sent && (
                    <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        {t.success}
                    </div>
                )}
                {error && <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}

                <div className="flex justify-end gap-2 pt-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                        {t.cancel}
                    </button>
                    <button
                        type="submit"
                        disabled={isPending || sent}
                        className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                        {t.submit}
                    </button>
                </div>
            </form>
        </div>
    );
}
