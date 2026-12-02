'use client';

import { useState } from 'react';
import { FileDown, FileText, Loader2 } from 'lucide-react';
import { pl } from '@/i18n/pl';
import type { ReportErrorCode } from '@/app/api/report/route';

interface ReportDownloadButtonProps {
    auditId: string;
    accessToken: string;
}

/** Prominent card with the PDF download. Shown only for unlocked audits; the server enforces the same rule. */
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
        <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm sm:p-5">
            <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                    <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900">{pl.report.cardTitle}</h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{pl.report.cardText}</p>
                </div>
            </div>
            <button
                type="button"
                onClick={handleDownload}
                disabled={isPending}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                {isPending ? pl.report.downloading : pl.report.download}
            </button>
            {error && (
                <p className="mt-2 text-xs text-red-700" role="alert">
                    {error}
                </p>
            )}
        </section>
    );
}
