import type { ReactNode } from 'react';
import Link from 'next/link';
import { pl } from '@/i18n/pl';
import { LEGAL_DOCS_VERSION } from '@/lib/legal';

export interface LegalSection {
    title: string;
    /** Falsy entries are skipped (lets pages drop optional paragraphs inline). */
    paragraphs: (ReactNode | false)[];
}

/** Shared layout for the terms of service and privacy policy. */
export function LegalPage({ title, sections }: { title: string; sections: LegalSection[] }) {
    return (
        <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-800">
            <article className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                <Link href="/" className="text-xs font-medium text-emerald-700 hover:underline">
                    ← {pl.header.title}
                </Link>
                <h1 className="mt-3 text-2xl font-bold text-slate-900">{title}</h1>
                <p className="mt-1 text-xs text-slate-500">Wersja z dnia {LEGAL_DOCS_VERSION}</p>
                <div className="mt-6 space-y-6 text-sm leading-relaxed">
                    {sections.map((s, i) => (
                        <section key={s.title}>
                            <h2 className="mb-2 font-semibold text-slate-900">
                                §{i + 1}. {s.title}
                            </h2>
                            <div className="space-y-2">
                                {s.paragraphs.filter(Boolean).map((p, j) => (
                                    <p key={j}>{p}</p>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            </article>
        </main>
    );
}
