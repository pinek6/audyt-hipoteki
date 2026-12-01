'use client';

import { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { pl } from '@/i18n/pl';
import type { ReportErrorCode } from '@/app/api/report/route';

interface ReportDownloadButtonProps {
    auditId: string;
    accessToken: string;
}

/** Shown only for unlocked audits; the server enforces the same rule. */
export function ReportDownloadButton({ auditId, accessToken }: ReportDownloadButtonProps) {
    const [isPending, setIsPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function handleDownload() {
        setIsPending(true);
        setError(null);
        try {
            const res = await fetch('/api/report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ auditId, accessToken }),
            });
            if (!res.ok) {
                const json = (await res.json().catch(() => null)) as { error?: ReportErrorCode } | null;
                setError(
                    json?.error === 'RATE_LIMITED'
                        ? pl.actionErrors.RATE_LIMITED
                        : json?.error === 'LOCKED'
                          ? pl.report.locked
                          : pl.report.downloadError
                );
                return;
            }
            const blob = await res.blob();
            const fileName =
                /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ??
                pl.report.fileName(new Date().toISOString().slice(0, 10));
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
        } catch {
            setError(pl.report.downloadError);
        } finally {
            setIsPending(false);
        }
    }

    return (
        <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
            <button
                type="button"
                onClick={handleDownload}
                disabled={isPending}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 disabled:opacity-60"
            >
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                {isPending ? pl.report.downloading : pl.report.download}
            </button>
            {error && (
                <p className="text-xs text-red-700" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}
