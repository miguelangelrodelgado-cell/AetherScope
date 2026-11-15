import React, { useMemo, useState } from 'react';
import useElementWidth from '../../hooks/useElementWidth.js';
import { niceDomain, labelIndexes, formatNumber } from './scale.js';
import { translate } from '../../i18n/index.jsx';

/**
 * Generic time-series chart (lines and/or bars) drawn in SVG.
 *
 * - Missing values (null/NaN) break lines; they are never interpolated.
 * - Bars of several series in one chart are grouped side by side.
 * - Pointer and arrow keys select a time step; the tooltip lists every series
 *   with its unit.
 */
export default function TimeSeriesChart({
  rows,
  series,
  xLabel,
  tooltipTitle,
  yTitle,
  unit,
  xTitle,
  height = 240,
  zeroBased = false,
  digits = 1,
  maxXLabels = 7,
  regions = [],
  markers = [],
  ariaLabel,
  tooltipNote,
  legendItems
}) {
  const [wrapRef, width] = useElementWidth();
  const [active, setActive] = useState(null);
  const compact = width < 520;
  const pad = { top: 16, right: compact ? 10 : 18, bottom: xTitle ? 46 : 30, left: compact ? 44 : 58 };
  const plotW = Math.max(40, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;
  const n = rows.length;

  const domain = useMemo(() => niceDomain(
    rows.flatMap(row => series.map(s => s.value(row))),
    { zero: zeroBased || series.every(s => s.type === 'bar'), ticks: compact ? 4 : 5 }
  ), [rows, series, zeroBased, compact]);

  const barSeries = series.filter(s => s.type === 'bar');
  const slot = plotW / Math.max(1, n);
  const hasBars = barSeries.length > 0;
  const x = index => pad.left + (hasBars || n === 1 ? (index + 0.5) * slot : (index / (n - 1)) * plotW);
  const y = value => pad.top + ((domain.max - value) / (domain.max - domain.min)) * plotH;
  const baseline = y(Math.max(domain.min, Math.min(0, domain.max)));
  const groupWidth = Math.min(slot * 0.74, 22 * barSeries.length + 6);
  const barWidth = Math.max(1, Math.min(groupWidth, 22));

  function linePath(s) {
    let d = '';
    let open = false;
    rows.forEach((row, index) => {
      const value = s.value(row);
      if (!Number.isFinite(value)) { open = false; return; }
      d += `${open ? 'L' : 'M'}${x(index).toFixed(1)} ${y(value).toFixed(1)} `;
      open = true;
    });
    return d;
  }

  function pickIndex(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * width;
    const raw = hasBars || n === 1 ? (px - pad.left) / slot - 0.5 : ((px - pad.left) / plotW) * (n - 1);
    setActive(Math.max(0, Math.min(n - 1, Math.round(raw))));
  }

  function onKeyDown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Escape') return setActive(null);
    setActive(current => {
      const from = current ?? 0;
      if (event.key === 'Home') return 0;
      if (event.key === 'End') return n - 1;
      return Math.max(0, Math.min(n - 1, from + (event.key === 'ArrowRight' ? 1 : -1)));
    });
  }

  const labels = labelIndexes(n, compact ? Math.min(4, maxXLabels) : maxXLabels);
  const activeRow = active != null ? rows[active] : null;
  const tooltipLeft = active != null ? Math.min(Math.max(x(active), 90), width - 90) : 0;

  return (
    <figure className="ts-chart" ref={wrapRef}>
      <div className="ts-legend" aria-hidden="true">
        {(legendItems ?? series.filter(s => !s.hideInLegend)).map(s => (
          <span key={s.key ?? s.label}><i className={s.type === 'bar' ? 'ts-swatch-bar' : 'ts-swatch-line'} style={{ '--swatch': s.color }} />{s.label}</span>
        ))}
      </div>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={ariaLabel}
        tabIndex={0}
        onPointerMove={pickIndex}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
      >
        {regions.map(region => {
          const from = Math.max(0, region.from);
          const to = Math.min(n - 1, region.to);
          if (to < from) return null;
          const left = hasBars || n === 1 ? pad.left + from * slot : x(from) - (from === 0 ? 0 : plotW / (n - 1) / 2);
          const right = hasBars || n === 1 ? pad.left + (to + 1) * slot : x(to) + (to === n - 1 ? 0 : plotW / (n - 1) / 2);
          return (
            <g key={region.label} className={`ts-region ${region.className || ''}`}>
              <rect x={left} y={pad.top} width={Math.max(0, right - left)} height={plotH} />
              <text x={left + 6} y={pad.top + 12}>{region.label}</text>
            </g>
          );
        })}
        {domain.ticks.map(tick => (
          <g key={tick}>
            <line className="ts-grid" x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
            <text className="ts-axis" x={pad.left - 8} y={y(tick) + 4} textAnchor="end">{formatNumber(tick, domain.decimals)}</text>
          </g>
        ))}
        <text className="ts-axis-title" transform={`translate(12 ${pad.top + plotH / 2}) rotate(-90)`} textAnchor="middle">{yTitle}</text>
        {hasBars && <line className="ts-baseline" x1={pad.left} x2={width - pad.right} y1={baseline} y2={baseline} />}
        {rows.map((row, index) => {
          // Lay out only the bar series that have a value at this step, so a
          // lone bar stays centred instead of leaving an empty slot.
          const present = barSeries.filter(s => Number.isFinite(s.value(row)));
          const width = present.length > 1 ? groupWidth / present.length - 1.5 : barWidth;
          return present.map((s, position) => {
            const value = s.value(row);
            const left = present.length > 1
              ? x(index) - groupWidth / 2 + position * (groupWidth / present.length) + 0.75
              : x(index) - width / 2;
            return (
              <rect
                key={`${s.key}-${index}`}
                x={left}
                y={Math.min(y(value), baseline)}
                width={Math.max(1, width)}
                height={Math.max(value === 0 ? 0 : 1, Math.abs(baseline - y(value)))}
                rx={Math.min(2, width / 3)}
                fill={s.colorOf ? s.colorOf(row) : s.color}
                opacity={active == null || active === index ? 1 : 0.45}
              />
            );
          });
        })}
        {series.filter(s => s.type !== 'bar').map(s => (
          <g key={s.key}>
            <path className="ts-line" d={linePath(s)} stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dash} />
            {(s.points || n <= 24) && rows.map((row, index) => {
              const value = s.value(row);
              if (!Number.isFinite(value)) return null;
              return <circle key={index} cx={x(index)} cy={y(value)} r={s.points === 'large' ? 3.4 : 2.2} fill={s.color} />;
            })}
          </g>
        ))}
        {markers.map(marker => (
          <g key={marker.label} className="ts-marker">
            <line x1={marker.x(x, slot)} x2={marker.x(x, slot)} y1={pad.top} y2={pad.top + plotH} />
            <text x={marker.x(x, slot) + 5} y={pad.top + 11}>{marker.label}</text>
          </g>
        ))}
        {labels.map(index => (
          <text key={index} className="ts-axis" x={x(index)} y={pad.top + plotH + 18} textAnchor={n > 1 && index === 0 && !hasBars ? 'start' : n > 1 && index === n - 1 && !hasBars ? 'end' : 'middle'}>{xLabel(rows[index], index)}</text>
        ))}
        {xTitle && <text className="ts-axis-title" x={pad.left + plotW / 2} y={height - 6} textAnchor="middle">{xTitle}</text>}
        {active != null && (
          <g className="ts-cursor">
            <line x1={x(active)} x2={x(active)} y1={pad.top} y2={pad.top + plotH} />
            {series.filter(s => s.type !== 'bar').map(s => Number.isFinite(s.value(activeRow)) && (
              <circle key={s.key} cx={x(active)} cy={y(s.value(activeRow))} r="4.5" fill="#000" stroke={s.color} strokeWidth="2" />
            ))}
          </g>
        )}
      </svg>
      {activeRow && (
        <div className="ts-tooltip" style={{ left: tooltipLeft }} role="status">
          <strong>{tooltipTitle(activeRow)}</strong>
          {series.map(s => {
            const value = s.value(activeRow);
            if (s.hideInTooltipWhenEmpty && !Number.isFinite(value)) return null;
            return (
              <span key={s.key}><i style={{ background: s.colorOf ? s.colorOf(activeRow) : s.color }} />{s.tooltipLabel ? s.tooltipLabel(activeRow) : s.label}<b>{Number.isFinite(value) ? `${formatNumber(value, s.digits ?? digits)} ${s.unit ?? unit}` : translate('sin dato')}</b></span>
            );
          })}
          {tooltipNote?.(activeRow) && <small>{tooltipNote(activeRow)}</small>}
        </div>
      )}
    </figure>
  );
}
