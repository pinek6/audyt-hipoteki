import path from 'node:path';
import { Document, Font, G, Line, Page, Path, StyleSheet, Svg, Text, View } from '@react-pdf/renderer';
import { pl } from '@/i18n/pl';
import type { AuditView, OfferView } from '../auditView';
import type { MonthlyPoint } from '../refinanceEngine';
import { verdictExplanation } from '../verdictText';
import { buildRecommendations, shouldListDocuments } from './recommendations';

/** Loan parameters as stored with the audit (the PDF is always built from the database, never the browser). */
export interface ReportLoanInput {
    currentBank: string;
    remainingPrincipal: number;
    remainingMonths: number;
    currentInterestRate: number;
    currentRateType: 'FIXED' | 'VARIABLE';
    fixedRateEndDate: string | null;
    propertyValue: number;
    currentMonthlyInsurance: number;
    currentEarlyRepaymentFeePct: number;
}

export interface ReportData {
    reportId: string;
    createdAt: Date;
    input: ReportLoanInput;
    audit: AuditView;
}

const FONT_DIR = path.join(process.cwd(), 'src/lib/report/fonts');
Font.register({
    family: 'Geist',
    fonts: [
        { src: path.join(FONT_DIR, 'Geist-Regular.ttf'), fontWeight: 400 },
        { src: path.join(FONT_DIR, 'Geist-SemiBold.ttf'), fontWeight: 600 },
        { src: path.join(FONT_DIR, 'Geist-Bold.ttf'), fontWeight: 700 },
    ],
});
// Polish words should never be hyphenated with English rules.
Font.registerHyphenationCallback((word) => [word]);

const C = {
    text: '#0f172a',
    muted: '#64748b',
    border: '#e2e8f0',
    surface: '#f8fafc',
    brand: '#059669',
    good: '#047857',
    bad: '#b91c1c',
    series: '#257de0',
    grid: '#e2e8f0',
    baseline: '#94a3b8',
};

/** A4 height in PDF points. */
const A4_HEIGHT = 841.89;

const VERDICT_TONE: Record<AuditView['verdict'], { bg: string; border: string; fg: string }> = {
    STRONGLY_RECOMMENDED: { bg: '#ecfdf5', border: '#6ee7b7', fg: '#065f46' },
    WORTH_CONSIDERING: { bg: '#fffbeb', border: '#fcd34d', fg: '#92400e' },
    NOT_WORTH_IT: { bg: '#f8fafc', border: '#cbd5e1', fg: '#1e293b' },
    SUBSIDY_BLOCKED: { bg: '#fef2f2', border: '#fca5a5', fg: '#991b1b' },
};

const s = StyleSheet.create({
    page: { fontFamily: 'Geist', fontSize: 9, color: C.text, paddingTop: 36, paddingBottom: 54, paddingHorizontal: 40, lineHeight: 1.4 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderBottomWidth: 2, borderBottomColor: C.brand, paddingBottom: 8, marginBottom: 14 },
    brand: { fontSize: 9, fontWeight: 700, color: C.brand, textTransform: 'uppercase', letterSpacing: 0.6 },
    title: { fontSize: 16, fontWeight: 700, marginTop: 2 },
    meta: { fontSize: 8, color: C.muted, textAlign: 'right' },
    section: { marginBottom: 14 },
    h2: { fontSize: 11, fontWeight: 700, marginBottom: 6 },
    verdictBox: { borderWidth: 1, borderRadius: 6, padding: 12, marginBottom: 12 },
    verdictTitle: { fontSize: 14, fontWeight: 700 },
    score: { fontSize: 8, fontWeight: 600, color: C.muted, marginBottom: 4 },
    stats: { flexDirection: 'row', marginTop: 10, gap: 6 },
    stat: { flex: 1, backgroundColor: '#ffffff', borderWidth: 1, borderColor: C.border, borderRadius: 4, padding: 7 },
    statLabel: { fontSize: 7.5, color: C.muted },
    statValue: { fontSize: 12, fontWeight: 700, marginTop: 2 },
    table: { borderWidth: 1, borderColor: C.border, borderRadius: 4 },
    tr: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.border },
    trLast: { flexDirection: 'row' },
    th: { fontSize: 7.5, fontWeight: 600, color: C.muted, padding: 5 },
    td: { padding: 5 },
    tdNum: { padding: 5, textAlign: 'right' },
    kvGrid: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: C.border, borderRadius: 4 },
    kv: { width: '50%', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 7, borderBottomWidth: 1, borderBottomColor: C.border },
    kvLabel: { color: C.muted },
    kvValue: { fontWeight: 600 },
    offer: { borderWidth: 1, borderColor: C.border, borderRadius: 4, padding: 8, marginBottom: 6 },
    offerHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
    offerRank: { fontSize: 7.5, fontWeight: 700, color: C.brand },
    offerName: { fontSize: 10, fontWeight: 700 },
    offerRow: { flexDirection: 'row', gap: 12, color: C.muted },
    note: { marginTop: 4, padding: 5, backgroundColor: C.surface, borderRadius: 3, fontSize: 8 },
    warning: { marginTop: 3, fontSize: 8, color: '#92400e' },
    li: { flexDirection: 'row', marginBottom: 5 },
    liNum: { width: 16, fontWeight: 700, color: C.brand },
    liText: { flex: 1 },
    callout: { backgroundColor: C.surface, borderRadius: 4, padding: 8, fontSize: 8, color: C.muted },
    footerRule: { position: 'absolute', top: A4_HEIGHT - 34, left: 40, right: 40, borderTopWidth: 1, borderTopColor: C.border },
    // Positioned from the top: with a page-level lineHeight, react-pdf drops bottom-anchored render-prop text.
    footerText: { position: 'absolute', top: A4_HEIGHT - 26, fontSize: 7, color: C.muted, width: 200 },
});

const t = pl.report;
const { pln, pct } = pl.format;

function signedPln(value: number): string {
    if (Math.round(value) === 0) return pln(0);
    return `${value > 0 ? '+' : '−'}${pln(Math.abs(value))}`;
}

/** A negative switching cost is a net bonus: say so instead of printing a confusing minus. */
function switchingLabel(value: number): string {
    return value < 0 ? pl.comparison.table.bonus(value) : signedPln(value);
}

/** The final comparison table lists at most this many offers. */
const ALL_OFFERS_TABLE_LIMIT = 5;

function formatDate(d: Date): string {
    return d.toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Warsaw' });
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
    return (
        <View style={s.stat}>
            <Text style={s.statLabel}>{label}</Text>
            <Text style={[s.statValue, color ? { color } : {}]}>{value}</Text>
        </View>
    );
}

function Summary({ audit }: { audit: AuditView }) {
    const tone = VERDICT_TONE[audit.verdict];
    const best = audit.bestOffer;
    const v = pl.verdict;
    return (
        <View style={[s.verdictBox, { backgroundColor: tone.bg, borderColor: tone.border }]}>
            {audit.verdict !== 'SUBSIDY_BLOCKED' && <Text style={s.score}>{v.score(audit.auditScore)}</Text>}
            <Text style={[s.verdictTitle, { color: tone.fg }]}>{v.titles[audit.verdict]}</Text>
            <Text style={{ marginTop: 4 }}>{verdictExplanation(audit)}</Text>
            {best && audit.verdict !== 'SUBSIDY_BLOCKED' && (
                <View style={s.stats}>
                    <Stat label={v.netSavings5Y} value={signedPln(best.netSavings5Y)} color={best.netSavings5Y > 0 ? C.good : C.bad} />
                    <Stat label={v.monthlySaving} value={signedPln(best.monthlySavingFirstMonth)} />
                    <Stat
                        label={best.switchingCostTotal < 0 ? v.switchingBonus : v.switchingCost}
                        value={best.switchingCostTotal < 0 ? `+${pln(Math.abs(best.switchingCostTotal))}` : pln(best.switchingCostTotal)}
                    />
                    <Stat
                        label={v.breakEven}
                        value={
                            best.breakEvenMonths === 0
                                ? v.breakEvenDayOne
                                : best.breakEvenMonths !== null
                                  ? `${best.breakEvenMonths} mies.`
                                  : v.breakEvenNone
                        }
                    />
                </View>
            )}
        </View>
    );
}

function CurrentLoan({ input, audit }: { input: ReportLoanInput; audit: AuditView }) {
    const f = t.loanFields;
    const rows: [string, string][] = [
        [f.bank, input.currentBank],
        [f.principal, pln(input.remainingPrincipal)],
        [f.term, pl.comparison.termValue(input.remainingMonths)],
        [f.rate, pct(input.currentInterestRate)],
        [f.rateType, t.rateTypes[input.currentRateType]],
        [f.fixedEnd, input.currentRateType === 'FIXED' ? (input.fixedRateEndDate ? formatDate(new Date(input.fixedRateEndDate)) : t.notProvided) : '—'],
        [f.propertyValue, pln(input.propertyValue)],
        [f.ltv, pct(audit.ltv, 1)],
        [f.insurance, pln(input.currentMonthlyInsurance)],
        [f.exitFee, pct(input.currentEarlyRepaymentFeePct, 1)],
    ];
    return (
        <View style={s.section} wrap={false}>
            <Text style={s.h2}>{t.sections.currentLoan}</Text>
            <View style={s.kvGrid}>
                {rows.map(([label, value]) => (
                    <View key={label} style={s.kv}>
                        <Text style={s.kvLabel}>{label}</Text>
                        <Text style={s.kvValue}>{value}</Text>
                    </View>
                ))}
            </View>
        </View>
    );
}

function Comparison({ input, audit, offer }: { input: ReportLoanInput; audit: AuditView; offer: OfferView }) {
    const tt = pl.comparison.table;
    const currentTotal = audit.currentTotalInterestAndFees5Y;
    const offerTotal = offer.totalInterestAndFees5Y + offer.switchingCostTotal;
    const currentFirstInsurance = audit.currentFirstMonthTotalOutflow - audit.currentFirstMonthInstallment;
    const rows: { label: string; current: string; after: string; diff: string; bold?: boolean; sub?: boolean }[] = [
        { label: tt.rate, current: pct(input.currentInterestRate), after: pct(offer.nominalRate), diff: `${((offer.nominalRate - input.currentInterestRate) * 100).toFixed(2).replace('.', ',')} p.p.` },
        { label: tt.firstPayment, current: pln(audit.currentFirstMonthTotalOutflow), after: pln(offer.firstMonthTotalOutflow), diff: signedPln(offer.firstMonthTotalOutflow - audit.currentFirstMonthTotalOutflow) },
        { label: tt.firstInstallment, current: pln(audit.currentFirstMonthInstallment), after: pln(offer.firstMonthInstallment), diff: signedPln(offer.firstMonthInstallment - audit.currentFirstMonthInstallment), sub: true },
        { label: tt.firstInsurance, current: pln(currentFirstInsurance), after: pln(offer.firstMonthInsuranceAndFees), diff: signedPln(offer.firstMonthInsuranceAndFees - currentFirstInsurance), sub: true },
        ...(offer.termMonths !== input.remainingMonths
            ? [{ label: tt.term, current: pl.comparison.termValue(input.remainingMonths), after: pl.comparison.termValue(offer.termMonths), diff: '' }]
            : []),
        { label: tt.switchingCost, current: pln(0), after: switchingLabel(offer.switchingCostTotal), diff: signedPln(offer.switchingCostTotal) },
        { label: tt.cost5y, current: pln(currentTotal), after: pln(offer.totalInterestAndFees5Y), diff: signedPln(offer.totalInterestAndFees5Y - currentTotal) },
        { label: tt.total5y, current: pln(currentTotal), after: pln(offerTotal), diff: signedPln(offerTotal - currentTotal), bold: true },
        ...(offer.totalInterestAndFeesLifetime !== undefined
            ? [{
                  label: pl.comparison.lifetimeRow,
                  current: pln(audit.currentTotalInterestAndFeesLifetime),
                  after: pln(offer.totalInterestAndFeesLifetime + offer.switchingCostTotal),
                  diff: signedPln(-offer.netSavingsLifetime),
              }]
            : []),
    ];
    const cols = [{ w: '40%' }, { w: '20%' }, { w: '20%' }, { w: '20%' }];
    return (
        <View style={s.section} wrap={false}>
            <Text style={s.h2}>{t.sections.comparison}</Text>
            <View style={s.table}>
                <View style={[s.tr, { backgroundColor: C.surface }]}>
                    {[tt.row, tt.current, tt.after, tt.difference].map((h, i) => (
                        <Text key={h} style={[s.th, { width: cols[i].w, textAlign: i === 0 ? 'left' : 'right' }]}>
                            {h}
                        </Text>
                    ))}
                </View>
                {rows.map((r, idx) => (
                    <View key={r.label} style={[idx === rows.length - 1 ? s.trLast : s.tr, r.bold ? { backgroundColor: C.surface } : {}]}>
                        <Text style={[s.td, { width: cols[0].w }, r.bold ? { fontWeight: 700 } : {}, r.sub ? { paddingLeft: 14, color: C.muted } : {}]}>{r.label}</Text>
                        <Text style={[s.tdNum, { width: cols[1].w }, r.bold ? { fontWeight: 700 } : {}]}>{r.current}</Text>
                        <Text style={[s.tdNum, { width: cols[2].w }, r.bold ? { fontWeight: 700 } : {}]}>{r.after}</Text>
                        <Text style={[s.tdNum, { width: cols[3].w, fontWeight: 600 }]}>{r.diff}</Text>
                    </View>
                ))}
            </View>
            <Text style={{ fontSize: 7.5, color: C.muted, marginTop: 3 }}>{pl.comparison.lifetimeFootnote}</Text>
        </View>
    );
}

/** Cumulative saving of switching, month 0-60 (same series as the "Zysk ze zmiany" chart in the app). */
function SavingsChart({ current, offer, breakEvenMonths }: { current: MonthlyPoint[]; offer: MonthlyPoint[]; breakEvenMonths: number | null }) {
    const values = offer.map((p, i) => current[i].cumulativeCost - p.cumulativeCost);
    const W = 515;
    const H = 150;
    const m = { top: 12, right: 54, bottom: 18, left: 48 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;
    const lo = Math.min(0, ...values);
    const hi = Math.max(0, ...values);
    const step = Math.pow(10, Math.floor(Math.log10((hi - lo || 1) / 4)));
    const niceStep = [1, 2, 2.5, 5, 10].map((k) => k * step).find((k) => (hi - lo) / k <= 4) ?? 10 * step;
    const yMin = Math.floor(lo / niceStep) * niceStep;
    const yMax = Math.ceil(hi / niceStep) * niceStep || niceStep;
    const ticks: number[] = [];
    for (let v = yMin; v <= yMax + niceStep / 1000; v += niceStep) ticks.push(v);
    const last = values.length - 1;
    const x = (i: number) => m.left + (i / last) * pw;
    const y = (v: number) => m.top + (1 - (v - yMin) / (yMax - yMin || 1)) * ph;
    const compact = (v: number) => `${v < 0 ? '−' : ''}${Math.abs(v) >= 1000 ? `${(Math.abs(v) / 1000).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} tys.` : Math.round(Math.abs(v))}`;
    const d = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

    return (
        <View style={s.section} wrap={false}>
            <Text style={s.h2}>{t.sections.chart}</Text>
            <Svg width={W} height={H}>
                {ticks.map((tick) => (
                    <G key={tick}>
                        <Line x1={m.left} x2={m.left + pw} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? C.baseline : C.grid} strokeWidth={tick === 0 ? 1 : 0.6} />
                        <Text x={m.left - 6} y={y(tick) + 3} style={{ fontFamily: 'Geist', fontSize: 7, fill: C.muted }} textAnchor="end">
                            {compact(tick)}
                        </Text>
                    </G>
                ))}
                {[0, 12, 24, 36, 48, 60].filter((mo) => mo <= last).map((mo) => (
                    <Text key={mo} x={x(mo)} y={H - 4} style={{ fontFamily: 'Geist', fontSize: 7, fill: C.muted }} textAnchor="middle">
                        {String(mo)}
                    </Text>
                ))}
                {breakEvenMonths !== null && breakEvenMonths > 0 && (
                    <G>
                        <Line x1={x(breakEvenMonths)} x2={x(breakEvenMonths)} y1={m.top} y2={m.top + ph} stroke={C.baseline} strokeWidth={0.8} strokeDasharray="3 3" />
                        <Text x={x(breakEvenMonths) + 3} y={m.top + 7} style={{ fontFamily: 'Geist', fontSize: 7, fill: C.muted }}>
                            {pl.comparison.breakEven(breakEvenMonths)}
                        </Text>
                    </G>
                )}
                <Path d={d} stroke={C.series} strokeWidth={1.6} fill="none" />
                <Text x={x(last) + 5} y={y(values[last]) + 3} style={{ fontFamily: 'Geist', fontSize: 7.5, fontWeight: 700, fill: C.text }}>
                    {compact(values[last])}
                </Text>
                <Text x={m.left + pw + 12} y={H - 4} style={{ fontFamily: 'Geist', fontSize: 7, fill: C.muted }}>
                    {pl.comparison.axisMonths}
                </Text>
            </Svg>
            <Text style={{ fontSize: 7.5, color: C.muted, marginTop: 2 }}>{t.chartCaption}</Text>
        </View>
    );
}

function Offers({ audit }: { audit: AuditView }) {
    const o = pl.offers;
    const offers = audit.rankedOffers.slice(0, 3);
    return (
        <View style={s.section}>
            <Text style={s.h2}>{t.sections.offers}</Text>
            {offers.map((offer, idx) => (
                <View key={offer.offerId} style={s.offer} wrap={false}>
                    <View style={s.offerHead}>
                        <View>
                            <Text style={s.offerRank}>{o.rank(idx + 1)}</Text>
                            <Text style={s.offerName}>
                                {offer.bankName ? `${offer.bankName} — ${offer.offerName}` : o.hiddenName(idx + 1, offer.rateType)}
                            </Text>
                        </View>
                        <View>
                            <Text style={[s.statLabel, { textAlign: 'right' }]}>{pl.verdict.netSavings5Y}</Text>
                            <Text style={{ fontSize: 11, fontWeight: 700, textAlign: 'right', color: offer.netSavings5Y > 0 ? C.good : C.bad }}>
                                {signedPln(offer.netSavings5Y)}
                            </Text>
                        </View>
                    </View>
                    <View style={s.offerRow}>
                        <Text>
                            {o.nominalRate} <Text style={{ color: C.text, fontWeight: 600 }}>{pct(offer.nominalRate)}</Text>
                        </Text>
                        <Text>
                            {o.firstMonthOutflow} <Text style={{ color: C.text, fontWeight: 600 }}>{pln(offer.firstMonthTotalOutflow)}</Text>
                        </Text>
                        <Text>
                            {o.entryBalance}{' '}
                            <Text style={{ color: C.text, fontWeight: 600 }}>
                                {offer.switchingCostTotal < 0 ? o.entryBonus(offer.switchingCostTotal) : o.entryCost(offer.switchingCostTotal)}
                            </Text>
                        </Text>
                    </View>
                    {offer.marginAfterFixed !== null && (
                        <Text style={{ fontSize: 8, color: C.muted, marginTop: 2 }}>
                            {o.afterFixed(offer.rateType, offer.referenceIndexAfter, offer.marginAfterFixed)}
                        </Text>
                    )}
                    <Text style={{ fontSize: 7.5, color: C.muted, marginTop: 2 }}>
                        {o.lifetime} {signedPln(offer.netSavingsLifetime)}
                        {offer.verifiedAt ? ` • ${o.dataAsOf(offer.verifiedAt)}` : ''} • {o.dataConfidence[offer.dataConfidence]}
                        {offer.sourceName ? ` • ${o.source}: ${offer.sourceName}` : ''}
                    </Text>
                    {offer.warnings.map((w) => (
                        <Text key={w.code} style={s.warning}>
                            • {o.warning(w)}
                        </Text>
                    ))}
                    {offer.notesForUser && (
                        <Text style={s.note}>
                            <Text style={{ fontWeight: 600 }}>{o.auditorNotes}</Text> {offer.notesForUser}
                        </Text>
                    )}
                </View>
            ))}
        </View>
    );
}

function SwitchingCost({ offer }: { offer: OfferView }) {
    const b = offer.switchingCostBreakdown;
    const lb = t.breakdown;
    const rows: [string, number][] = (
        [
            [lb.valuationFee, b.valuationFee],
            [lb.courtAndTaxFee, b.courtAndTaxFee],
            [lb.newBankCommission, b.newBankCommission],
            [lb.oldBankExitFee, b.oldBankExitFee],
            [lb.firstYearLifeInsUpfront, b.firstYearLifeInsUpfront],
            [lb.cashbackBonus, -b.cashbackBonus],
        ] as [string, number][]
    ).filter(([, v]) => Math.round(v) !== 0);
    return (
        <View style={s.section} wrap={false}>
            <Text style={s.h2}>{t.sections.switchingCost}</Text>
            <View style={s.table}>
                {rows.map(([label, value]) => (
                    <View key={label} style={s.tr}>
                        <Text style={[s.td, { width: '75%' }]}>{label}</Text>
                        <Text style={[s.tdNum, { width: '25%' }]}>{signedPln(value)}</Text>
                    </View>
                ))}
                <View style={[s.trLast, { backgroundColor: C.surface }]}>
                    <Text style={[s.td, { width: '75%', fontWeight: 700 }]}>{lb.total}</Text>
                    <Text style={[s.tdNum, { width: '25%', fontWeight: 700 }]}>{signedPln(offer.switchingCostTotal)}</Text>
                </View>
            </View>
        </View>
    );
}

function NumberedList({ title, items }: { title: string; items: string[] }) {
    const item = (text: string, idx: number) => (
        <View key={idx} style={s.li} wrap={false}>
            <Text style={s.liNum}>{idx + 1}.</Text>
            <Text style={s.liText}>{text}</Text>
        </View>
    );
    return (
        <View style={s.section}>
            {/* Heading and first item are one unbreakable block, so the heading never ends a page alone. */}
            <View wrap={false}>
                <Text style={s.h2}>{title}</Text>
                {items.length > 0 && item(items[0], 0)}
            </View>
            {items.slice(1).map((text, idx) => item(text, idx + 1))}
        </View>
    );
}

/** Every offer that beats the current loan over 5 years, side by side with the current loan. */
function AllBetterOffers({ input, audit }: { input: ReportLoanInput; audit: AuditView }) {
    const ta = t.allOffers;
    const allBetter = audit.rankedOffers.filter((o) => o.netSavings5Y > 0);
    const better = allBetter.slice(0, ALL_OFFERS_TABLE_LIMIT);
    const currentInsurance = audit.currentFirstMonthTotalOutflow - audit.currentFirstMonthInstallment;
    const cols = ['24%', '9%', '11%', '10%', '11%', '12%', '11%', '12%'];
    const head = [ta.variant, ta.rate, ta.installment, ta.insurance, ta.switchingCost, ta.cost5y, ta.net5y, ta.netLifetime];
    const cell = (i: number, bold = false) => [s.tdNum, { width: cols[i], paddingHorizontal: 3 }, i === 0 ? { textAlign: 'left' as const } : {}, bold ? { fontWeight: 700 } : {}];
    const rows = [
        {
            key: 'current',
            name: ta.currentLoan,
            detail: input.currentBank,
            values: [pct(input.currentInterestRate), pln(audit.currentFirstMonthInstallment), pln(currentInsurance), pln(0), pln(audit.currentTotalInterestAndFees5Y), '—', '—'],
        },
        ...better.map((o) => ({
            key: o.offerId,
            name: `#${audit.rankedOffers.indexOf(o) + 1} ${o.bankName}`,
            detail: o.offerName,
            values: [
                pct(o.nominalRate),
                pln(o.firstMonthInstallment),
                pln(o.firstMonthInsuranceAndFees),
                switchingLabel(o.switchingCostTotal),
                pln(o.totalInterestAndFees5Y + o.switchingCostTotal),
                signedPln(o.netSavings5Y),
                signedPln(o.netSavingsLifetime),
            ],
        })),
    ];
    return (
        <View style={s.section}>
            <Text style={s.h2} minPresenceAhead={80}>
                {ta.title}
            </Text>
            <Text style={{ fontSize: 8, color: C.muted, marginBottom: 4 }}>{ta.intro(better.length)}</Text>
            <View style={[s.table, { fontSize: 7.5 }]}>
                <View style={[s.tr, { backgroundColor: C.surface }]} fixed>
                    {head.map((h, i) => (
                        <Text key={h} style={[s.th, { width: cols[i], paddingHorizontal: 3, textAlign: i === 0 ? 'left' : 'right' }]}>
                            {h}
                        </Text>
                    ))}
                </View>
                {rows.map((r, idx) => (
                    <View key={r.key} wrap={false} style={[idx === rows.length - 1 ? s.trLast : s.tr, idx === 0 ? { backgroundColor: C.surface } : {}]}>
                        <View style={{ width: cols[0], padding: 5, paddingHorizontal: 3 }}>
                            <Text style={{ fontWeight: 600 }}>{r.name}</Text>
                            <Text style={{ fontSize: 6.5, color: C.muted }}>{r.detail}</Text>
                        </View>
                        {r.values.map((v, i) => (
                            <Text key={i} style={cell(i + 1, i === 5 && idx > 0)}>
                                {v}
                            </Text>
                        ))}
                    </View>
                ))}
            </View>
            {allBetter.length > better.length && (
                <Text style={{ fontSize: 7.5, color: C.muted, marginTop: 3 }}>{ta.moreOffers(allBetter.length)}</Text>
            )}
            <Text style={{ fontSize: 7, color: C.muted, marginTop: 3 }}>{ta.footnote}</Text>
        </View>
    );
}

export function ReportDocument({ data }: { data: ReportData }) {
    const { audit, input } = data;
    const best = audit.bestOffer;
    const hasSchedules = Boolean(audit.currentSchedule && best?.schedule);
    const showOfferDetails = best !== null && audit.verdict !== 'SUBSIDY_BLOCKED';
    const date = formatDate(data.createdAt);

    return (
        <Document title={t.title} author={t.brand} language="pl">
            <Page size="A4" style={s.page}>
                <View style={s.header} fixed>
                    <View>
                        <Text style={s.brand}>{t.brand}</Text>
                        <Text style={s.title}>{t.title}</Text>
                    </View>
                    <Text style={s.meta}>{t.meta(date, data.reportId)}</Text>
                </View>

                <Summary audit={audit} />
                <CurrentLoan input={input} audit={audit} />
                {showOfferDetails && <Comparison input={input} audit={audit} offer={best} />}
                {showOfferDetails && hasSchedules && (
                    <SavingsChart current={audit.currentSchedule} offer={best.schedule} breakEvenMonths={best.breakEvenMonths} />
                )}
                {showOfferDetails && audit.verdict !== 'NOT_WORTH_IT' && <Offers audit={audit} />}
                {showOfferDetails && audit.verdict !== 'NOT_WORTH_IT' && <SwitchingCost offer={best} />}

                <NumberedList title={t.sections.recommendations} items={buildRecommendations(audit).map(t.recommendations)} />
                {shouldListDocuments(audit) && <NumberedList title={t.sections.documents} items={t.documents} />}

                <View style={s.section} wrap={false}>
                    <Text style={s.h2}>{t.sections.assumptions}</Text>
                    {audit.assumptions.map((a) => (
                        <Text key={a.code} style={{ fontSize: 8, color: C.muted, marginBottom: 2 }}>
                            • {pl.assumptions(a)}
                        </Text>
                    ))}
                    <Text style={[s.callout, { marginTop: 6 }]}>{t.disclaimer}</Text>
                    <Text style={{ fontSize: 7.5, color: C.muted, marginTop: 4 }}>{pl.rankingInfo}</Text>
                    <Text style={{ fontSize: 7.5, color: C.muted, marginTop: 2 }}>{pl.ratesNotice}</Text>
                </View>

                {showOfferDetails && audit.rankedOffers.some((o) => o.netSavings5Y > 0) && <AllBetterOffers input={input} audit={audit} />}

                <View style={s.footerRule} fixed />
                <Text style={[s.footerText, { left: 40 }]} fixed>
                    {t.brand}
                </Text>
                <Text
                    style={[s.footerText, { left: 355, textAlign: 'right' }]}
                    fixed
                    render={({ pageNumber, totalPages }) => t.page(pageNumber, totalPages)}
                />
            </Page>
        </Document>
    );
}
