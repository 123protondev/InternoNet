import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
} from 'lucide-react';
import type { CustomerAccount, SortDirection, UsageRecord } from '../types/isp.ts';
import { formatDataGb, formatSpeed } from '../lib/billing.ts';
import { paginateList, sortRecords } from '../services/ispDataService.ts';

interface UsageChartsPanelProps {
  customer: CustomerAccount;
  records: UsageRecord[];
  onSimulateNextDay: () => Promise<void>;
  simulating: boolean;
}

type RangeWindow = 7 | 14 | 30;
type UsageSortField = 'date' | 'downloadGb' | 'uploadGb' | 'peakMbps' | 'avgLatencyMs';

export function UsageChartsPanel({
  customer,
  records,
  onSimulateNextDay,
  simulating,
}: UsageChartsPanelProps) {
  const [rangeDays, setRangeDays] = useState<RangeWindow>(14);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [searchDate, setSearchDate] = useState('');
  const [sortField, setSortField] = useState<UsageSortField>('date');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);

  const chartSlice = useMemo(() => {
    const sortedAsc = [...records].sort((a, b) => a.date.localeCompare(b.date));
    return sortedAsc.slice(-rangeDays);
  }, [records, rangeDays]);

  const maxDayTotalGb = useMemo(() => {
    const peak = chartSlice.reduce(
      (max, r) => Math.max(max, r.downloadGb + r.uploadGb),
      10,
    );
    return Math.ceil(peak / 10) * 10;
  }, [chartSlice]);

  const totals = useMemo(() => {
    const totalDl = records.reduce((s, r) => s + r.downloadGb, 0);
    const totalUl = records.reduce((s, r) => s + r.uploadGb, 0);
    const avgLat = records.length
      ? records.reduce((s, r) => s + r.avgLatencyMs, 0) / records.length
      : 0;
    const peakSpeed = records.reduce((m, r) => Math.max(m, r.peakMbps), 0);
    return { totalDl, totalUl, totalTransfer: totalDl + totalUl, avgLat, peakSpeed };
  }, [records]);

  const capProgressPct =
    customer.dataCapGb > 0
      ? Math.min(100, (totals.totalTransfer / customer.dataCapGb) * 100)
      : null;

  const filteredAndSorted = useMemo(() => {
    const q = searchDate.trim().toLowerCase();
    const filtered = q
      ? records.filter((r) => r.date.toLowerCase().includes(q))
      : records;

    return sortRecords(
      filtered,
      (item) => {
        switch (sortField) {
          case 'downloadGb':
            return item.downloadGb;
          case 'uploadGb':
            return item.uploadGb;
          case 'peakMbps':
            return item.peakMbps;
          case 'avgLatencyMs':
            return item.avgLatencyMs;
          case 'date':
          default:
            return item.date;
        }
      },
      sortDir,
    );
  }, [records, searchDate, sortField, sortDir]);

  const paged = useMemo(
    () => paginateList(filteredAndSorted, page, 8),
    [filteredAndSorted, page],
  );

  const toggleSort = (field: UsageSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
    setPage(1);
  };

  const activeHover =
    chartSlice.find((r) => r.id === hoveredId) ??
    chartSlice[chartSlice.length - 1] ??
    null;

  return (
    <div className="space-y-6">
      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Cycle Transfer</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
            {formatDataGb(totals.totalTransfer)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            {customer.dataCapGb === 0
              ? 'Unlimited fiber allowance'
              : `${capProgressPct?.toFixed(1)}% of ${customer.dataCapGb} GB cap`}
          </div>
          {capProgressPct !== null && (
            <div className="mt-2.5 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  capProgressPct > 85 ? 'bg-amber-600' : 'bg-blue-600'
                }`}
                style={{ width: `${capProgressPct}%` }}
              />
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Download / Upload Split
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
            {formatDataGb(totals.totalDl)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
            Upload: {formatDataGb(totals.totalUl)} across {records.length} days
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Peak Line Speed</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
            {formatSpeed(totals.peakSpeed)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            Provisioned tier: {formatSpeed(customer.downloadMbps)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Mean Round-Trip Latency</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
            {totals.avgLat.toFixed(1)} ms
          </div>
          <div className="text-xs text-emerald-700 font-medium mt-1.5">
            Nominal optical link quality
          </div>
        </div>
      </div>

      {/* Interactive Usage Charts Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Daily Bandwidth Telemetry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Aggregated daily download and upload transfer with optical latency trend
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {([7, 14, 30] as RangeWindow[]).map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => setRangeDays(win)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    rangeDays === win
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {win} Days
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={simulating}
              onClick={() => void onSimulateNextDay()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {simulating ? 'Generating...' : 'Simulate Next Day'}
            </button>
          </div>
        </div>

        {/* Active Hover Readout Strip */}
        {activeHover && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
            <div className="flex items-center gap-2 font-medium text-slate-900">
              <Activity className="w-3.5 h-3.5 text-blue-600" />
              <span className="font-mono tabular-nums">{activeHover.date}</span>
            </div>
            <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
              <span className="text-slate-700">
                DL: <strong className="text-blue-700">{activeHover.downloadGb.toFixed(1)} GB</strong>
              </span>
              <span className="text-slate-700">
                UL: <strong className="text-slate-900">{activeHover.uploadGb.toFixed(1)} GB</strong>
              </span>
              <span className="text-slate-700">
                Peak: <strong>{activeHover.peakMbps} Mbps</strong>
              </span>
              <span className="text-slate-700">
                Latency: <strong>{activeHover.avgLatencyMs.toFixed(1)} ms</strong>
              </span>
              <span className="text-slate-700">
                Loss: <strong>{activeHover.packetLossPct.toFixed(2)}%</strong>
              </span>
            </div>
          </div>
        )}

        {/* Stacked SVG Bar Chart */}
        {chartSlice.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            No usage records yet. Click &ldquo;Simulate Next Day&rdquo; to generate telemetry.
          </div>
        ) : (
          <div className="mt-5">
            <div className="flex items-center justify-end gap-5 text-xs text-slate-500 mb-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
                Download (GB)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-400 inline-block" />
                Upload (GB)
              </span>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${Math.max(640, chartSlice.length * 42)} 220`}
                className="w-full h-56 select-none"
                role="img"
                aria-label="Daily download and upload usage bar chart"
              >
                {/* Horizontal gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                  const y = 185 - tick * 160;
                  const val = Math.round(maxDayTotalGb * tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={42}
                        x2={Math.max(640, chartSlice.length * 42) - 10}
                        y1={y}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeDasharray={tick === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={36}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-mono"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {chartSlice.map((rec, idx) => {
                  const chartWidth = Math.max(640, chartSlice.length * 42) - 56;
                  const step = chartWidth / chartSlice.length;
                  const barW = Math.min(24, Math.max(10, step * 0.58));
                  const x = 48 + idx * step + (step - barW) / 2;

                  const dlH = (rec.downloadGb / maxDayTotalGb) * 160;
                  const ulH = (rec.uploadGb / maxDayTotalGb) * 160;
                  const dlY = 185 - dlH;
                  const ulY = dlY - ulH;
                  const isHovered = activeHover?.id === rec.id;

                  return (
                    <g
                      key={rec.id}
                      onMouseEnter={() => setHoveredId(rec.id)}
                      onFocus={() => setHoveredId(rec.id)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={x - 4}
                        y={20}
                        width={barW + 8}
                        height={170}
                        fill={isHovered ? '#f1f5f9' : 'transparent'}
                        rx={4}
                      />
                      <rect
                        x={x}
                        y={ulY}
                        width={barW}
                        height={Math.max(1, ulH)}
                        fill={isHovered ? '#64748b' : '#94a3b8'}
                        rx={2}
                      />
                      <rect
                        x={x}
                        y={dlY}
                        width={barW}
                        height={Math.max(2, dlH)}
                        fill={isHovered ? '#1d4ed8' : '#2563eb'}
                        rx={2}
                      />
                      {(chartSlice.length <= 15 || idx % 2 === 0) && (
                        <text
                          x={x + barW / 2}
                          y={205}
                          textAnchor="middle"
                          className="fill-slate-500 text-[10px] font-mono"
                        >
                          {rec.date.slice(5)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}
      </div>

      {/* Paginated, Filterable, Sortable Usage Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Usage History Ledger
          </h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchDate}
              onChange={(e) => {
                setSearchDate(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by date (YYYY-MM-DD)"
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Date
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('downloadGb')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                  >
                    Download
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('uploadGb')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                  >
                    Upload
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('peakMbps')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                  >
                    Peak Rate
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-6 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('avgLatencyMs')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                  >
                    Latency / Loss
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {paged.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    No matching daily records found.
                  </td>
                </tr>
              ) : (
                paged.items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-6 font-mono tabular-nums text-slate-900">
                      {row.date}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {row.downloadGb.toFixed(1)} GB
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {row.uploadGb.toFixed(1)} GB
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.peakMbps} Mbps
                    </td>
                    <td className="py-2.5 px-6 text-right font-mono tabular-nums text-slate-600">
                      {row.avgLatencyMs.toFixed(1)} ms · {row.packetLossPct.toFixed(2)}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span className="font-mono tabular-nums">
            Showing {paged.totalMatching === 0 ? 0 : (paged.page - 1) * paged.pageSize + 1}–
            {Math.min(paged.page * paged.pageSize, paged.totalMatching)} of {paged.totalMatching}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!paged.hasPrevPage}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md text-slate-700 disabled:opacity-40 hover:bg-slate-100"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={!paged.hasNextPage}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md text-slate-700 disabled:opacity-40 hover:bg-slate-100"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
