import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { pl } from '@/i18n/pl';
import { FEEDBACK_EMAIL, FEEDBACK_FORM_URL, OPERATOR } from '@/lib/legal';
import { AuditApp } from '@/components/audit/AuditApp';

export default function HomePage() {
    return (
        <main className="min-h-screen bg-slate-50 text-slate-900">
            <header className="border-b border-slate-200 bg-white">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                            <ShieldCheck className="h-6 w-6" />
                        </div>
                        <div>
                            <h1 className="text-lg font-bold leading-tight text-slate-900">{pl.header.title}</h1>
                            <p className="text-xs text-slate-500">{pl.header.tagline}</p>
                        </div>
                    </div>
                    <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 sm:inline-block">
                        {pl.header.badge}
                    </span>
                </div>
            </header>

            <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
                <span className="mr-1.5 rounded-full bg-amber-200 px-2 py-0.5 font-semibold">{pl.beta.label}</span>
                {pl.beta.text}{' '}
                <a href={FEEDBACK_FORM_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
                    {pl.beta.survey}
                </a>{' '}
                {pl.beta.or}{' '}
                {FEEDBACK_EMAIL ? (
                    <a
                        href={`mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(pl.beta.mailSubject)}`}
                        className="font-semibold underline underline-offset-2"
                    >
                        {pl.beta.cta} ({FEEDBACK_EMAIL})
                    </a>
                ) : (
                    pl.beta.cta
                )}
            </div>

            <AuditApp />

            <footer className="border-t border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
                <p className="mx-auto max-w-4xl">{pl.footer}</p>
                <nav className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 font-medium">
                    <Link href="/regulamin" className="hover:text-slate-800 hover:underline">
                        {pl.footerLinks.terms}
                    </Link>
                    <Link href="/polityka-prywatnosci" className="hover:text-slate-800 hover:underline">
                        {pl.footerLinks.privacy}
                    </Link>
                    <span>
                        {pl.footerLinks.contact}: {OPERATOR.email}
                    </span>
                </nav>
            </footer>
        </main>
    );
}
