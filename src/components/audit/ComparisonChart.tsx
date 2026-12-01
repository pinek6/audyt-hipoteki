'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { pl } from '@/i18n/pl';
import type { MonthlyPoint } from '@/lib/refinanceEngine';

/**
 * savings: cumulative saving of switching (single series, crosses zero at break-even)
 * cost:    cumulative cost of both variants
 * payment: monthly payment of both variants
 */
export type ChartMode = 'savings' | 'cost' | 'payment';

interface ComparisonChartProps {
    mode: ChartMode;
    current: MonthlyPoint[];
    offer: MonthlyPoint[];
    breakEvenMonths: number | null;
    /** Month after which the current fixed rate resets, if within the horizon. */
    rateResetMonth: number | null;
}

interface Series {
    key: 'current' | 'new';
    label: string;
    color: string;
    dashed: boolean;
    values: number[]; // indexed by month
}

// Validated categorical pair (dataviz palette slots 1-2): orange = current loan, blue = after refinancing.
// Orange is below 3:1 on white, so it also gets a dashed stroke, direct end labels and the table view.
const COLOR_CURRENT = '#f47230';
const COLOR_NEW = '#257de0';
const GRID = '#e2e8f0';
const BASELINE = '#94a3b8';
const AXIS_TEXT = '#64748b';
const MARKER = '#94a3b8';

const t = pl.comparison;
const { pln } = pl.format;

function useElementWidth<T extends HTMLElement>() {
    const ref = useRef<T>(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        setWidth(Math.floor(el.getBoundingClientRect().width));
        const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    return { ref, width };
}

function niceTicks(min: number, max: number, count = 4): number[] {
    const range = max - min || 1;
    const rough = range / count;
    const magnitude = Math.pow(10, Math.floor(Math.log10(rough)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? 10 * magnitude;
    const start = Math.floor(min / step) * step;
    const ticks: number[] = [];
    for (let v = start; v <= max + step * 0.001; v += step) ticks.push(Math.round(v * 100) / 100);
    if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
    return ticks;
}

function compactPln(value: number): string {
    const abs = Math.abs(value);
    const sign = value < 0 ? '−' : '';
    if (abs >= 1000) {
        return `${sign}${(abs / 1000).toLocaleString('pl-PL', { maximumFractionDigits: abs >= 100_000 ? 0 : 1 })} tys.`;
    }
    return `${sign}${Math.round(abs).toLocaleString('pl-PL')}`;
}

function signedPln(value: number): string {
    return `${value > 0 ? '+' : value < 0 ? '−' : ''}${pln(Math.abs(value))}`;
}

export function ComparisonChart({ mode, current, offer, breakEvenMonths, rateResetMonth }: ComparisonChartProps) {
    const { ref, width } = useElementWidth<HTMLDivElement>();
    const [hoverMonth, setHoverMonth] = useState<number | null>(null);

    const firstMonth = mode === 'payment' ? 1 : 0;
    const lastMonth = Math.min(current.length, offer.length) - 1;

    const series: Series[] = useMemo(() => {
        if (mode === 'savings') {
            return [
                {
                    key: 'new',
                    label: t.seriesSavings,
                    color: COLOR_NEW,
                    dashed: false,
                    values: offer.map((p, i) => current[i].cumulativeCost - p.cumulativeCost),
                },
            ];
        }
        const pick = (p: MonthlyPoint) => (mode === 'cost' ? p.cumulativeCost : p.payment);
        return [
            { key: 'current', label: t.seriesCurrent, color: COLOR_CURRENT, dashed: true, values: current.map(pick) },
            { key: 'new', label: t.seriesNew, color: COLOR_NEW, dashed: false, values: offer.map(pick) },
        ];
    }, [mode, current, offer]);

    const isNarrow = width > 0 && width < 480;
    const height = isNarrow ? 220 : 260;
    const margin = { top: 26, right: isNarrow ? 12 : 76, bottom: 30, left: 56 };
    const plotW = Math.max(0, width - margin.left - margin.right);
    const plotH = height - margin.top - margin.bottom;

    const yTicks = useMemo(() => {
        const all = series.flatMap((s) => s.values.slice(firstMonth, lastMonth + 1));
        return niceTicks(Math.min(0, ...all), Math.max(0, ...all));
    }, [series, firstMonth, lastMonth]);
    const yMin = yTicks[0];
    const yMax = yTicks[yTicks.length - 1];

    const x = (month: number) => margin.left + ((month - firstMonth) / (lastMonth - firstMonth)) * plotW;
    const y = (v: number) => margin.top + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;

    const path = (values: number[]) =>
        values
            .slice(firstMonth, lastMonth + 1)
            .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i + firstMonth).toFixed(1)},${y(v).toFixed(1)}`)
            .join('');

    const xTicks = [0, 12, 24, 36, 48, 60].filter((m) => m >= firstMonth && m <= lastMonth);
    if (mode === 'payment' && !xTicks.includes(1)) xTicks.unshift(1);

    function monthFromPointer(e: PointerEvent<SVGRectElement>) {
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = (e.clientX - rect.left) / rect.width;
        return Math.round(firstMonth + Math.min(1, Math.max(0, ratio)) * (lastMonth - firstMonth));
    }

    function handleKey(e: KeyboardEvent<SVGRectElement>) {
        const step = e.shiftKey ? 12 : 1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            setHoverMonth((m) => {
                const base = m ?? (e.key === 'ArrowRight' ? firstMonth - step : lastMonth + step);
                const next = base + (e.key === 'ArrowRight' ? step : -step);
                return Math.min(lastMonth, Math.max(firstMonth, next));
            });
        }
        if (e.key === 'Escape') setHoverMonth(null);
    }

    // Direct end labels, nudged apart when they would collide.
    const endLabels = series.map((s) => ({ s, y: y(s.values[lastMonth]) }));
    if (endLabels.length === 2 && Math.abs(endLabels[0].y - endLabels[1].y) < 14) {
        const mid = (endLabels[0].y + endLabels[1].y) / 2;
        const sign = endLabels[0].y <= endLabels[1].y ? -1 : 1;
        endLabels[0].y = mid + sign * 7;
        endLabels[1].y = mid - sign * 7;
    }

    const month = hoverMonth !== null ? Math.min(Math.max(hoverMonth, firstMonth), lastMonth) : null;
    const showBreakEven = mode !== 'payment' && breakEvenMonths !== null && breakEvenMonths > 0;
    const showReset = mode !== 'cost' && rateResetMonth !== null && rateResetMonth > 0 && rateResetMonth < lastMonth;

    function verticalMarker(atMonth: number, label: string) {
        const mx = x(atMonth);
        const anchor = mx > margin.left + plotW * 0.7 ? 'end' : 'start';
        return (
            <g aria-hidden="true">
                <line x1={mx} x2={mx} y1={margin.top} y2={margin.top + plotH} stroke={MARKER} strokeDasharray="3 3" />
                <text x={mx + (anchor === 'start' ? 4 : -4)} y={margin.top - 10} textAnchor={anchor} fontSize={11} fill={AXIS_TEXT}>
                    {label}
                </text>
            </g>
        );
    }

    return (
        <div ref={ref} className="relative w-full select-none">
            {width > 0 && (
                <svg width={width} height={height} role="img" aria-label={t.chartAria(t.tabs[mode])}>
                    {/* Grid + y axis */}
                    {yTicks.map((tick) => (
                        <g key={tick}>
                            <line
                                x1={margin.left}
                                x2={margin.left + plotW}
                                y1={y(tick)}
                                y2={y(tick)}
                                stroke={tick === 0 ? BASELINE : GRID}
                            />
                            <text x={margin.left - 8} y={y(tick) + 4} textAnchor="end" fontSize={11} fill={AXIS_TEXT}>
                                {compactPln(tick)}
                            </text>
                        </g>
                    ))}

                    {/* X axis */}
                    {xTicks.map((m) => (
                        <text key={m} x={x(m)} y={height - 10} textAnchor="middle" fontSize={11} fill={AXIS_TEXT}>
                            {m}
                        </text>
                    ))}
                    {!isNarrow && (
                        <text x={margin.left + plotW + 14} y={height - 10} textAnchor="start" fontSize={11} fill={AXIS_TEXT}>
                            {t.axisMonths}
                        </text>
                    )}

                    {showBreakEven && verticalMarker(breakEvenMonths!, t.breakEven(breakEvenMonths!))}
                    {showReset && verticalMarker(rateResetMonth! + 0.5, t.rateReset)}

                    {/* Series */}
                    {series.map((s) => (
                        <path
                            key={s.key}
                            d={path(s.values)}
                            fill="none"
                            stroke={s.color}
                            strokeWidth={2}
                            strokeDasharray={s.dashed ? '6 4' : undefined}
                            strokeLinejoin="round"
                        />
                    ))}

                    {/* Direct end labels (wide screens) */}
                    {!isNarrow &&
                        endLabels.map(({ s, y: labelY }) => (
                            <g key={s.key}>
                                <circle cx={x(lastMonth)} cy={y(s.values[lastMonth])} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />
                                <text x={x(lastMonth) + 8} y={labelY + 4} fontSize={11} fontWeight={600} fill="#334155">
                                    {compactPln(s.values[lastMonth])}
                                </text>
                            </g>
                        ))}

                    {/* Crosshair */}
                    {month !== null && (
                        <g aria-hidden="true">
                            <line x1={x(month)} x2={x(month)} y1={margin.top} y2={margin.top + plotH} stroke="#475569" strokeWidth={1} />
                            {series.map((s) => (
                                <circle key={s.key} cx={x(month)} cy={y(s.values[month])} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />
                            ))}
                        </g>
                    )}

                    {/* Hit area: the whole plot, so readers aim at a month, not a 2px line */}
                    <rect
                        x={margin.left}
                        y={margin.top}
                        width={plotW}
                        height={plotH}
                        fill="transparent"
                        tabIndex={0}
                        aria-label={t.keyboardHint}
                        className="cursor-crosshair outline-none focus-visible:outline-2 focus-visible:outline-emerald-500"
                        onPointerMove={(e) => setHoverMonth(monthFromPointer(e))}
                        onPointerDown={(e) => setHoverMonth(monthFromPointer(e))}
                        onPointerLeave={(e) => e.pointerType === 'mouse' && setHoverMonth(null)}
                        onKeyDown={handleKey}
                        onBlur={() => setHoverMonth(null)}
                    />
                </svg>
            )}

            {month !== null && width > 0 && (
                <div
                    className="pointer-events-none absolute top-1 z-10 w-52 rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-lg"
                    style={{ left: Math.min(Math.max(x(month) - 104, 0), width - 208) }}
                    role="status"
                >
                    <p className="mb-1.5 font-medium text-slate-500">{t.monthLabel(month)}</p>
                    {series.map((s) => (
                        <TooltipRow
                            key={s.key}
                            color={s.color}
                            dashed={s.dashed}
                            value={mode === 'savings' ? signedPln(s.values[month]) : pln(s.values[month])}
                            label={s.label}
                        />
                    ))}
                    {series.length === 2 && (
                        <div className="mt-1.5 flex justify-between border-t border-slate-100 pt-1.5">
                            <span className="text-slate-500">{t.difference}</span>
                            <strong className="text-slate-900">{signedPln(series[0].values[month] - series[1].values[month])}</strong>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function TooltipRow({ color, value, label, dashed }: { color: string; value: string; label: string; dashed?: boolean }) {
    return (
        <div className="flex items-center gap-2 py-0.5">
            <svg width="14" height="4" aria-hidden="true" className="shrink-0">
                <line x1="0" x2="14" y1="2" y2="2" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '4 2' : undefined} />
            </svg>
            <strong className="text-slate-900">{value}</strong>
            <span className="truncate text-slate-500">{label}</span>
        </div>
    );
}

export function ChartLegend() {
    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
                <svg width="18" height="4" aria-hidden="true">
                    <line x1="0" x2="18" y1="2" y2="2" stroke={COLOR_CURRENT} strokeWidth="2" strokeDasharray="5 3" />
                </svg>
                {t.seriesCurrent}
            </span>
            <span className="inline-flex items-center gap-1.5">
                <svg width="18" height="4" aria-hidden="true">
                    <line x1="0" x2="18" y1="2" y2="2" stroke={COLOR_NEW} strokeWidth="2" />
                </svg>
                {t.seriesNew}
            </span>
        </div>
    );
}
