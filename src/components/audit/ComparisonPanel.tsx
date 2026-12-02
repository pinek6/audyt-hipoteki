'use client';

import { useState } from 'react';
import { LineChart, Lock } from 'lucide-react';
import { pl } from '@/i18n/pl';
import type { AuditView, OfferView } from '@/lib/auditView';
import { ChartLegend, ComparisonChart, type ChartMode } from './ComparisonChart';

const COMPARED_OFFERS = 3;
const HORIZON_MONTHS = 60;
const t = pl.comparison;
const { pln, pct } = pl.format;

interface ComparisonPanelProps {
    audit: AuditView;
    currentInterestRate: number;
    currentRemainingMonths: number;
}

function signedPln(value: number): string {
    if (Math.round(value) === 0) return pln(0);
    return `${value > 0 ? '+' : '−'}${pln(Math.abs(value))}`;
}

/** Positive difference = the offer costs more (bad); negative = cheaper (good). */
function DiffCell({ value, lowerIsBetter = true }: { value: number; lowerIsBetter?: boolean }) {
    const better = lowerIsBetter ? value < -0.5 : value > 0.5;
    const worse = lowerIsBetter ? value > 0.5 : value < -0.5;
    const color = better ? 'text-emerald-700' : worse ? 'text-red-700' : 'text-slate-500';
    return <td className={`px-3 py-2 text-right font-semibold tabular-nums ${color}`}>{signedPln(value)}</td>;
}

function ComparisonTable({
    audit,
    offer,
    currentInterestRate,
    currentRemainingMonths,
}: {
    audit: AuditView;
    offer: OfferView;
    currentInterestRate: number;
    currentRemainingMonths: number;
}) {
    const tt = t.table;
    const currentTotal = audit.currentTotalInterestAndFees5Y;
    const offerCost5y = offer.totalInterestAndFees5Y;
    const offerTotal = offerCost5y + offer.switchingCostTotal;

    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-xs">
                <caption className="sr-only">{tt.caption}</caption>
                <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                        <th scope="col" className="px-3 py-2 font-medium">{tt.row}</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">{tt.current}</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">{tt.after}</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">{tt.difference}</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr>
                        <th scope="row" className="px-3 py-2 text-left font-normal">{tt.rate}</th>
                        <td className="px-3 py-2 text-right tabular-nums">{pct(currentInterestRate)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{pct(offer.nominalRate)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                            {((offer.nominalRate - currentInterestRate) * 100).toFixed(2).replace('.', ',')} p.p.
                        </td>
                    </tr>
                    <tr>
                        <th scope="row" className="px-3 py-2 text-left font-normal">{tt.firstPayment}</th>
                        <td className="px-3 py-2 text-right tabular-nums">{pln(audit.currentFirstMonthTotalOutflow)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{pln(offer.firstMonthTotalOutflow)}</td>
                        <DiffCell value={offer.firstMonthTotalOutflow - audit.currentFirstMonthTotalOutflow} />
                    </tr>
                    <tr className="text-slate-500">
                        <th scope="row" className="py-1.5 pl-6 pr-3 text-left font-normal">{tt.firstInstallment}</th>
                        <td className="px-3 py-1.5 text-right tabular-nums">{pln(audit.currentFirstMonthInstallment)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{pln(offer.firstMonthInstallment)}</td>
                        <DiffCell value={offer.firstMonthInstallment - audit.currentFirstMonthInstallment} />
                    </tr>
                    <tr className="text-slate-500">
                        <th scope="row" className="py-1.5 pl-6 pr-3 text-left font-normal">{tt.firstInsurance}</th>
                        <td className="px-3 py-1.5 text-right tabular-nums">{pln(audit.currentFirstMonthTotalOutflow - audit.currentFirstMonthInstallment)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{pln(offer.firstMonthInsuranceAndFees)}</td>
                        <DiffCell value={offer.firstMonthInsuranceAndFees - (audit.currentFirstMonthTotalOutflow - audit.currentFirstMonthInstallment)} />
                    </tr>
                    {offer.termMonths !== currentRemainingMonths && (
                        <tr>
                            <th scope="row" className="px-3 py-2 text-left font-normal">{tt.term}</th>
                            <td className="px-3 py-2 text-right">{t.termValue(currentRemainingMonths)}</td>
                            <td className="px-3 py-2 text-right">{t.termValue(offer.termMonths)}</td>
                            <td className="px-3 py-2" />
                        </tr>
                    )}
                    <tr>
                        <th scope="row" className="px-3 py-2 text-left font-normal">{tt.switchingCost}</th>
                        <td className="px-3 py-2 text-right tabular-nums">{pln(0)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                            {offer.switchingCostTotal < 0 ? tt.bonus(offer.switchingCostTotal) : signedPln(offer.switchingCostTotal)}
                        </td>
                        <DiffCell value={offer.switchingCostTotal} />
                    </tr>
                    <tr>
                        <th scope="row" className="px-3 py-2 text-left font-normal">{tt.cost5y}</th>
                        <td className="px-3 py-2 text-right tabular-nums">{pln(currentTotal)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{pln(offerCost5y)}</td>
                        <DiffCell value={offerCost5y - currentTotal} />
                    </tr>
                    <tr className="bg-slate-50 font-semibold text-slate-900">
                        <th scope="row" className="px-3 py-2 text-left">{tt.total5y}</th>
                        <td className="px-3 py-2 text-right tabular-nums">{pln(currentTotal)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{pln(offerTotal)}</td>
                        <DiffCell value={offerTotal - currentTotal} />
                    </tr>
                    {offer.totalInterestAndFeesLifetime !== undefined && (
                        <tr>
                            <th scope="row" className="px-3 py-2 text-left font-normal">{t.lifetimeRow}</th>
                            <td className="px-3 py-2 text-right tabular-nums">{pln(audit.currentTotalInterestAndFeesLifetime)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">
                                {pln(offer.totalInterestAndFeesLifetime + offer.switchingCostTotal)}
                            </td>
                            <DiffCell value={-offer.netSavingsLifetime} />
                        </tr>
                    )}
                </tbody>
            </table>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{t.lifetimeFootnote}</p>
        </div>
    );
}

/** Free teaser: only the cumulative-saving chart for the best offer; the rest is part of the paid report. */
function LockedComparison({ audit }: { audit: AuditView }) {
    const summary = audit.summary;
    if (!summary || !audit.currentSchedule || !summary.schedule) return null;
    const rateResetMonth =
        audit.monthsUntilFixedEnds !== null && audit.monthsUntilFixedEnds < HORIZON_MONTHS ? audit.monthsUntilFixedEnds : null;

    return (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-2.5">
                <LineChart className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                    <h3 className="font-bold text-slate-900">{t.title}</h3>
                    <p className="text-xs text-slate-500">{t.lockedSubtitle}</p>
                </div>
            </div>
            <div className="space-y-2">
                <ChartLegend />
                <ComparisonChart
                    mode="cost"
                    current={audit.currentSchedule}
                    offer={summary.schedule}
                    breakEvenMonths={summary.breakEvenMonths}
                    rateResetMonth={rateResetMonth}
                />
                <p className="text-[11px] leading-relaxed text-slate-500">{t.tabHints.cost}</p>
            </div>
            <p className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {t.lockedNote}
            </p>
        </section>
    );
}

export function ComparisonPanel(props: ComparisonPanelProps) {
    return props.audit.isUnlocked ? <UnlockedComparison {...props} /> : <LockedComparison audit={props.audit} />;
}

function UnlockedComparison({ audit, currentInterestRate, currentRemainingMonths }: ComparisonPanelProps) {
    const offers = audit.rankedOffers.slice(0, COMPARED_OFFERS);
    const [selectedIdx, setSelectedIdx] = useState(0);
    const [mode, setMode] = useState<ChartMode>('cost');

    const offer = offers[Math.min(selectedIdx, offers.length - 1)];
    // Audits saved before schedules existed have no chart data.
    if (!offer || !audit.currentSchedule || !offer.schedule) return null;

    const longTermIdx = audit.longTermAlternative
        ? audit.rankedOffers.findIndex((o) => o.offerId === audit.longTermAlternative!.offerId)
        : -1;
    const longTermRank = longTermIdx >= 0 ? longTermIdx + 1 : null;

    const rateResetMonth =
        audit.monthsUntilFixedEnds !== null && audit.monthsUntilFixedEnds < HORIZON_MONTHS
            ? audit.monthsUntilFixedEnds
            : null;

    return (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-2.5">
                <LineChart className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                    <h3 className="font-bold text-slate-900">{t.title}</h3>
                    <p className="text-xs text-slate-500">{t.subtitle}</p>
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
                {offers.length > 1 ? (
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={pl.offers.title}>
                        {offers.map((o, idx) => (
                            <button
                                key={o.offerId}
                                type="button"
                                role="radio"
                                aria-checked={idx === selectedIdx}
                                onClick={() => setSelectedIdx(idx)}
                                className={`max-w-[14rem] truncate rounded-full border px-3 py-1 text-xs font-medium transition ${
                                    idx === selectedIdx
                                        ? 'border-slate-900 bg-slate-900 text-white'
                                        : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                                }`}
                            >
                                {t.offerChip(idx + 1, o.bankName)}
                            </button>
                        ))}
                    </div>
                ) : (
                    <span />
                )}

                <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="tablist">
                    {(['cost', 'payment'] as const).map((m) => (
                        <button
                            key={m}
                            type="button"
                            role="tab"
                            aria-selected={mode === m}
                            onClick={() => setMode(m)}
                            className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                                mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            {t.tabs[m]}
                        </button>
                    ))}
                </div>
            </div>

            <div className="space-y-2">
                <ChartLegend />
                <ComparisonChart
                    mode={mode}
                    current={audit.currentSchedule}
                    offer={offer.schedule}
                    breakEvenMonths={offer.breakEvenMonths}
                    rateResetMonth={rateResetMonth}
                />
                <p className="text-[11px] leading-relaxed text-slate-500">{t.tabHints[mode]}</p>
            </div>

            {longTermRank !== null && audit.longTermAlternative && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    {t.longTermAlternative(longTermRank, audit.longTermAlternative.extraLifetimeSavings)}
                </p>
            )}

            <ComparisonTable
                audit={audit}
                offer={offer}
                currentInterestRate={currentInterestRate}
                currentRemainingMonths={currentRemainingMonths}
            />
        </section>
    );
}
