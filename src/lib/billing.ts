import type { IspPackage, ProRataCalculation } from '../types/isp.ts';

const VAT_RATE = 0.2;

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getBillingCycleBounds(referenceDate: Date, billingDay: number): {
  cycleStart: Date;
  cycleEnd: Date;
  cycleDays: number;
  remainingDays: number;
} {
  const clampedBillingDay = Math.min(Math.max(Math.floor(billingDay), 1), 28);
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const day = referenceDate.getDate();

  let cycleStart: Date;
  let cycleEnd: Date;

  if (day >= clampedBillingDay) {
    cycleStart = new Date(year, month, clampedBillingDay);
    cycleEnd = new Date(year, month + 1, clampedBillingDay);
  } else {
    cycleStart = new Date(year, month - 1, clampedBillingDay);
    cycleEnd = new Date(year, month, clampedBillingDay);
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const cycleDays = Math.max(
    1,
    Math.round((cycleEnd.getTime() - cycleStart.getTime()) / msPerDay),
  );
  const todayMidnight = new Date(year, month, day);
  const remainingDays = Math.max(
    1,
    Math.min(
      cycleDays,
      Math.round((cycleEnd.getTime() - todayMidnight.getTime()) / msPerDay),
    ),
  );

  return { cycleStart, cycleEnd, cycleDays, remainingDays };
}

/**
 * Computes mid-month pro-rata credit and charge when switching broadband packages.
 */
export function calculateProRataChange(
  currentMonthlyRate: number,
  currentPackageName: string,
  newPackage: IspPackage,
  effectiveDateInput: Date = new Date(),
  billingDay: number = 1,
): ProRataCalculation {
  const { cycleStart, cycleEnd, cycleDays, remainingDays } =
    getBillingCycleBounds(effectiveDateInput, billingDay);

  const oldDailyRate = currentMonthlyRate / cycleDays;
  const newDailyRate = newPackage.monthlyPrice / cycleDays;

  const unusedCredit = -roundCurrency(
    currentMonthlyRate * (remainingDays / cycleDays),
  );
  const newPlanCharge = roundCurrency(
    newPackage.monthlyPrice * (remainingDays / cycleDays),
  );
  const netSubtotal = roundCurrency(newPlanCharge + unusedCredit);
  const taxAmount = roundCurrency(netSubtotal * VAT_RATE);
  const netTotal = roundCurrency(netSubtotal + taxAmount);

  const cycleEndDisplay = new Date(cycleEnd.getTime() - 24 * 60 * 60 * 1000);
  const summary = `Mid-cycle switch from ${currentPackageName} to ${newPackage.name} (${remainingDays}/${cycleDays} days remaining)`;

  return {
    effectiveDate: toIsoDate(effectiveDateInput),
    billingCycleStart: toIsoDate(cycleStart),
    billingCycleEnd: toIsoDate(cycleEndDisplay),
    cycleDays,
    remainingDays,
    oldDailyRate: roundCurrency(oldDailyRate),
    newDailyRate: roundCurrency(newDailyRate),
    unusedCredit,
    newPlanCharge,
    netSubtotal,
    taxAmount,
    netTotal,
    isUpgrade: newPackage.monthlyPrice >= currentMonthlyRate,
    summary,
    lineItems: [
      {
        description: `Unused service credit: ${currentPackageName} (${remainingDays}/${cycleDays} days)`,
        amount: unusedCredit,
      },
      {
        description: `Pro-rata charge: ${newPackage.name} (${remainingDays}/${cycleDays} days)`,
        amount: newPlanCharge,
      },
    ],
  };
}

export function formatCurrency(amount: number): string {
  const abs = Math.abs(amount).toFixed(2);
  return amount < 0 ? `-£${abs}` : `£${abs}`;
}

export function formatSpeed(mbps: number): string {
  if (mbps >= 1000) {
    const gbps = mbps / 1000;
    return `${Number.isInteger(gbps) ? gbps : gbps.toFixed(1)} Gbps`;
  }
  return `${mbps} Mbps`;
}

export function formatDataGb(gb: number): string {
  if (gb >= 1000) {
    return `${(gb / 1024).toFixed(2)} TB`;
  }
  return `${gb.toFixed(1)} GB`;
}
