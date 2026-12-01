import { ShieldCheck } from 'lucide-react';
import { pl } from '@/i18n/pl';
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

            <AuditApp />

            <footer className="border-t border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
                {pl.footer}
            </footer>
        </main>
    );
}
