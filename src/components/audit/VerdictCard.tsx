import { AlertOctagon, Info, Sparkles } from 'lucide-react';
import { pl } from '@/i18n/pl';
import type { AuditView } from '@/lib/auditView';
import { FIXED_RATE_ENDING_SOON_MONTHS } from '@/lib/refinanceEngine';

const { pln } = pl.format;

function verdictExplanation(audit: AuditView): string {
    const t = pl.verdict;
    const best = audit.bestOffer;
    if (audit.verdict === 'SUBSIDY_BLOCKED') return t.subsidyBlocked;
    if (!best || audit.verdict === 'NOT_WORTH_IT') return t.notWorthIt;

    const breakEven = t.breakEvenPhrase(best.breakEvenMonths);
    const base =
        audit.verdict === 'STRONGLY_RECOMMENDED'
            ? t.stronglyRecommended(breakEven, best.netSavings5Y)
            : t.worthConsidering(breakEven, best.netSavings5Y);
    const endingSoon =
        audit.monthsUntilFixedEnds !== null && audit.monthsUntilFixedEnds <= FIXED_RATE_ENDING_SOON_MONTHS
            ? t.fixedEndingSoon(audit.monthsUntilFixedEnds)
            : '';
    return base + endingSoon;
}

function StatTile({ label, value, tone = 'neutral' }: { label: string; value: string; tone?: 'neutral' | 'good' | 'bad' }) {
    const color = tone === 'good' ? 'text-emerald-600' : tone === 'bad' ? 'text-red-600' : 'text-slate-900';
    return (
        <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <p className="text-xs text-slate-500">{label}</p>
            <p className={`mt-1 text-lg font-bold ${color}`}>{value}</p>
        </div>
    );
}

function Assumptions({ audit }: { audit: AuditView }) {
    if (audit.assumptions.length === 0) return null;
    return (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white/80 p-3.5 text-xs text-slate-600">
            <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-700">
                <Info className="h-3.5 w-3.5" /> {pl.verdict.assumptionsTitle}
            </p>
            <ul className="list-disc space-y-1 pl-5">
                {audit.assumptions.map((a) => (
                    <li key={a.code}>{pl.assumptions(a)}</li>
                ))}
            </ul>
        </div>
    );
}

export function VerdictCard({ audit }: { audit: AuditView }) {
    const t = pl.verdict;

    if (audit.verdict === 'SUBSIDY_BLOCKED') {
        return (
            <div className="space-y-3 rounded-2xl border-2 border-red-300 bg-red-50 p-6 shadow-sm">
                <div className="flex items-center gap-2.5 text-red-700">
                    <AlertOctagon className="h-7 w-7 shrink-0" />
                    <h2 className="text-xl font-extrabold">{t.titles.SUBSIDY_BLOCKED}</h2>
                </div>
                <p className="text-sm leading-relaxed text-red-900">{t.subsidyBlocked}</p>
            </div>
        );
    }

    const best = audit.bestOffer;
    const frame =
        audit.verdict === 'STRONGLY_RECOMMENDED'
            ? 'border-emerald-300 bg-emerald-50/60'
            : audit.verdict === 'WORTH_CONSIDERING'
              ? 'border-amber-300 bg-amber-50/60'
              : 'border-slate-300 bg-white';

    return (
        <div className={`rounded-2xl border p-6 shadow-sm ${frame}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-800 shadow-xs">
                    {t.score(audit.auditScore)}
                </span>
                <span className="text-xs text-slate-500">{t.summary(audit.ltv, audit.rankedOffers.length)}</span>
            </div>

            <h2 className="mt-3 text-2xl font-extrabold text-slate-900">{t.titles[audit.verdict]}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{verdictExplanation(audit)}</p>

            {best && (
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <StatTile
                        label={t.netSavings5Y}
                        value={`${best.netSavings5Y > 0 ? '+' : ''}${pln(best.netSavings5Y)}`}
                        tone={best.netSavings5Y > 0 ? 'good' : 'bad'}
                    />
                    <StatTile label={t.monthlySaving} value={pln(best.monthlySavingFirstMonth)} />
                    <StatTile
                        label={best.switchingCostTotal < 0 ? t.switchingBonus : t.switchingCost}
                        value={
                            best.switchingCostTotal < 0
                                ? `+${pln(Math.abs(best.switchingCostTotal))}`
                                : pln(best.switchingCostTotal)
                        }
                        tone={best.switchingCostTotal < 0 ? 'good' : 'neutral'}
                    />
                    <StatTile
                        label={t.breakEven}
                        value={
                            best.breakEvenMonths === 0
                                ? t.breakEvenDayOne
                                : best.breakEvenMonths !== null
                                  ? `${best.breakEvenMonths} mies.`
                                  : t.breakEvenNone
                        }
                    />
                </div>
            )}

            {best && best.goldenMiddleMonthsSaved > 6 && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-white/90 p-3.5 text-xs text-slate-700">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                        {(() => {
                            const g = t.goldenMiddle(
                                audit.currentFirstMonthInstallment,
                                best.firstMonthInstallment,
                                best.goldenMiddleMonthsSaved
                            );
                            return (
                                <>
                                    <strong>{g.label}</strong> {g.body}
                                </>
                            );
                        })()}
                    </div>
                </div>
            )}

            <Assumptions audit={audit} />
        </div>
    );
}
