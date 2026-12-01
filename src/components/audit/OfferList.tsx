import type { ReactNode } from 'react';
import { AlertTriangle, Lock, Unlock } from 'lucide-react';
import { pl } from '@/i18n/pl';
import type { AuditView, OfferTeaser, OfferView } from '@/lib/auditView';

const TOP_OFFERS_COUNT = 3;
const { pln, pct } = pl.format;

function OfferCard({ offer, rank, isUnlocked }: { offer: OfferView; rank: number; isUnlocked: boolean }) {
    const t = pl.offers;
    const title =
        isUnlocked && offer.bankName ? `${offer.bankName} — ${offer.offerName}` : t.hiddenName(rank, offer.rateType);

    return (
        <div className="rounded-xl border border-slate-200 p-4 transition hover:border-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <span className="text-xs font-semibold text-emerald-700">{t.rank(rank)}</span>
                    <h4 className="text-base font-bold text-slate-900">{title}</h4>
                </div>
                <div className="text-right">
                    <p className="text-xs text-slate-500">{pl.verdict.netSavings5Y}</p>
                    <p className={`text-base font-bold ${offer.netSavings5Y > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {offer.netSavings5Y > 0 ? '+' : ''}
                        {pln(offer.netSavings5Y)}
                    </p>
                </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-3">
                <div>
                    <span className="text-slate-500">{t.nominalRate}</span> <strong>{pct(offer.nominalRate)}</strong>
                    {offer.marginAfterFixed !== null && (
                        <span className="block text-[11px] text-slate-500">
                            {t.afterFixed(offer.rateType, offer.referenceIndexAfter, offer.marginAfterFixed)}
                        </span>
                    )}
                </div>
                <div>
                    <span className="text-slate-500">{t.firstMonthOutflow}</span>{' '}
                    <strong>{pln(offer.firstMonthTotalOutflow)}</strong>
                </div>
                <div>
                    <span className="text-slate-500">{t.entryBalance}</span>{' '}
                    <strong>
                        {offer.switchingCostTotal < 0
                            ? t.entryBonus(offer.switchingCostTotal)
                            : t.entryCost(offer.switchingCostTotal)}
                    </strong>
                </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span>
                    {t.lifetime}{' '}
                    <strong className={offer.netSavingsLifetime > 0 ? 'text-emerald-700' : 'text-red-700'}>
                        {offer.netSavingsLifetime > 0 ? '+' : ''}
                        {pln(offer.netSavingsLifetime)}
                    </strong>
                </span>
                <span>
                    {offer.verifiedAt ? t.dataAsOf(offer.verifiedAt) : null}
                    {offer.verifiedAt ? ' • ' : null}
                    {t.dataConfidence[offer.dataConfidence]}
                    {isUnlocked && offer.sourceUrl && (
                        <>
                            {' • '}
                            <a href={offer.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-700">
                                {t.source}
                            </a>
                        </>
                    )}
                </span>
            </div>

            {offer.warnings.length > 0 && (
                <ul className="mt-3 space-y-1 text-[11px] text-amber-800">
                    {offer.warnings.map((w) => (
                        <li key={w.code} className="flex items-start gap-1.5">
                            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                            {t.warning(w)}
                        </li>
                    ))}
                </ul>
            )}

            {isUnlocked && offer.notesForUser && (
                <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                    <strong>{t.auditorNotes}</strong> {offer.notesForUser}
                </p>
            )}
        </div>
    );
}

/** Locked view: rank, rate type and 5-year net savings only — details come with the paid report. */
function LockedOffers({ teasers }: { teasers: OfferTeaser[] }) {
    const t = pl.offers;
    return (
        <div className="space-y-2">
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {teasers.map((offer) => (
                    <li key={offer.rank} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div>
                            <span className="block text-[11px] font-semibold text-emerald-700">{t.rank(offer.rank)}</span>
                            <span className="text-sm font-bold text-slate-900">{t.hiddenName(offer.rank, offer.rateType)}</span>
                        </div>
                        <div className="text-right">
                            <span className="block text-[11px] text-slate-500">{pl.verdict.netSavings5Y}</span>
                            <span className={`text-sm font-bold ${offer.netSavings5Y > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                {offer.netSavings5Y > 0 ? '+' : ''}
                                {pln(offer.netSavings5Y)}
                            </span>
                        </div>
                    </li>
                ))}
            </ul>
            <p className="flex items-start gap-2 text-xs text-slate-500">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {t.lockedDetails}
            </p>
        </div>
    );
}

export function OfferList({ audit, children }: { audit: AuditView; children?: ReactNode }) {
    const t = pl.offers;
    return (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">{t.title}</h3>
                {audit.isUnlocked ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                        <Unlock className="h-3.5 w-3.5" /> {t.unlocked}
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600">
                        <Lock className="h-3.5 w-3.5" /> {t.locked}
                    </span>
                )}
            </div>

            {audit.isUnlocked ? (
                <div className="space-y-3">
                    {audit.rankedOffers.slice(0, TOP_OFFERS_COUNT).map((offer, idx) => (
                        <OfferCard key={offer.offerId} offer={offer} rank={idx + 1} isUnlocked />
                    ))}
                </div>
            ) : (
                <LockedOffers teasers={audit.offerTeasers.slice(0, TOP_OFFERS_COUNT)} />
            )}

            {audit.isUnlocked && audit.rejections.length > 0 && (
                <details className="text-xs text-slate-600">
                    <summary className="cursor-pointer font-medium">{t.rejectedSummary(audit.rejectedCount)}</summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                        {audit.rejections.map((r, idx) => (
                            <li key={idx}>
                                {r.bankName} ({r.offerName}): {t.rejection(r.reason)}
                            </li>
                        ))}
                    </ul>
                </details>
            )}

            <div className="space-y-1 border-t border-slate-100 pt-3 text-[11px] leading-snug text-slate-500">
                <p>{pl.rankingInfo}</p>
                <p>{pl.ratesNotice}</p>
            </div>

            {children}
        </div>
    );
}
