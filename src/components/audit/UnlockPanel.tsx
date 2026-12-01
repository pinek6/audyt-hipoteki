'use client';

import { useState } from 'react';
import { pl } from '@/i18n/pl';

interface UnlockPanelProps {
    onUnlock: (code: string) => Promise<string | null>;
}

/** Promo-code form. `onUnlock` resolves to an error message, or null on success. */
export function UnlockPanel({ onUnlock }: UnlockPanelProps) {
    const t = pl.unlock;
    const [code, setCode] = useState('');
    const [message, setMessage] = useState<string | null>(null);
    const [isPending, setIsPending] = useState(false);

    async function handleUnlock() {
        setIsPending(true);
        setMessage(await onUnlock(code));
        setIsPending(false);
    }

    return (
        <div className="rounded-xl bg-slate-900 p-4 text-white">
            <p className="text-sm font-semibold">{t.title}</p>
            <p className="mt-1 text-xs text-slate-300">{t.betaHint}</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                    type="text"
                    placeholder={t.placeholder}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder:text-slate-400"
                />
                <button
                    type="button"
                    onClick={handleUnlock}
                    disabled={isPending || !code.trim()}
                    className="shrink-0 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                    {t.button}
                </button>
            </div>
            {message && <p className="mt-2 text-xs text-amber-300">{message}</p>}
        </div>
    );
}
