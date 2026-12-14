import type { IspPackage, UsageRecord } from '../types/isp.ts';
import { toIsoDate } from './billing.ts';

export const DEFAULT_ISP_PACKAGES: IspPackage[] = [
  {
    id: 'pkg_fiber_150',
    code: 'SS-F150',
    name: 'Skyline Fiber 150',
    tier: 'residential',
    downloadMbps: 150,
    uploadMbps: 50,
    dataCapGb: 1000,
    monthlyPrice: 34.0,
    slaTarget: '99.5% Uptime',
    hardwareIncluded: 'InternoNet Hub AX3000',
    description:
      'Reliable full-fiber broadband for remote work, 4K streaming, and everyday households.',
    isActive: true,
  },
  {
    id: 'pkg_fiber_500',
    code: 'SS-F500',
    name: 'Skyline Fiber 500',
    tier: 'residential',
    downloadMbps: 500,
    uploadMbps: 250,
    dataCapGb: 2500,
    monthlyPrice: 49.0,
    slaTarget: '99.8% Uptime',
    hardwareIncluded: 'InternoNet Gateway Wi-Fi 6E',
    description:
      'High-capacity fiber with low-jitter routing for multi-user households and cloud backups.',
    isActive: true,
  },
  {
    id: 'pkg_fiber_1000',
    code: 'SS-F1000',
    name: 'Skyline Gigabit 1000',
    tier: 'residential',
    downloadMbps: 1000,
    uploadMbps: 1000,
    dataCapGb: 0,
    monthlyPrice: 68.0,
    slaTarget: '99.9% Uptime',
    hardwareIncluded: 'InternoNet Pro Wi-Fi 7 ONT',
    description:
      'Symmetric 1 Gbps full-fiber with uncapped monthly transfer and priority peering.',
    isActive: true,
  },
  {
    id: 'pkg_biz_2500',
    code: 'SS-B2500',
    name: 'Metro Business 2.5G',
    tier: 'business',
    downloadMbps: 2500,
    uploadMbps: 2500,
    dataCapGb: 0,
    monthlyPrice: 129.0,
    slaTarget: '99.99% SLA (4h Fix)',
    hardwareIncluded: 'Dual-WAN 10G SFP+ ONT',
    description:
      'Dedicated business-grade symmetric XGS-PON link with static IPv4/IPv6 block and 4-hour NOC SLA.',
    isActive: true,
  },
];

function seededRatio(seedStr: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

export function buildSimulatedUsageRecord(
  customerId: string,
  ownerUid: string,
  date: Date,
  downloadMbps: number,
  dataCapGb: number,
): Omit<UsageRecord, 'id' | 'createdAt'> {
  const iso = toIsoDate(date);
  const r1 = seededRatio(`${customerId}-${iso}-dl`);
  const r2 = seededRatio(`${customerId}-${iso}-ul`);
  const r3 = seededRatio(`${customerId}-${iso}-lat`);

  const dayOfWeek = date.getDay();
  const weekendBoost = dayOfWeek === 0 || dayOfWeek === 6 ? 1.28 : 1.0;

  const baseDailyTargetGb =
    dataCapGb > 0 ? Math.max(12, (dataCapGb * 0.62) / 30) : Math.min(85, downloadMbps * 0.045);

  const downloadGb = Number(
    Math.max(4.5, baseDailyTargetGb * weekendBoost * (0.65 + r1 * 0.75)).toFixed(1),
  );
  const uploadGb = Number(
    Math.max(1.2, downloadGb * (0.18 + r2 * 0.22)).toFixed(1),
  );
  const peakMbps = Math.round(downloadMbps * (0.58 + r1 * 0.36));
  const avgLatencyMs = Number((4.2 + r3 * 6.8).toFixed(1));
  const packetLossPct = r3 > 0.88 ? Number((0.02 + (r3 - 0.88) * 0.6).toFixed(2)) : 0;

  return {
    customerId,
    ownerUid,
    date: iso,
    downloadGb,
    uploadGb,
    peakMbps,
    avgLatencyMs,
    packetLossPct,
  };
}
