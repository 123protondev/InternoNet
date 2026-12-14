import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  Router,
  Search,
} from 'lucide-react';
import {
  calculateProRataChange,
  formatCurrency,
  formatSpeed,
  toIsoDate,
} from '../lib/billing.ts';
import {
  FIELD_LIMITS,
  type CustomerAccount,
  type InvoiceRecord,
  type InvoiceStatus,
  type InvoiceType,
  type IspPackage,
  type SortDirection,
} from '../types/isp.ts';
import { paginateList, sortRecords } from '../services/ispDataService.ts';

const GATEWAY_IMAGE_PATH = '/src/assets/images/gateway_fiber_ont_1797239049721.jpg';

interface PackageBillingViewProps {
  customer: CustomerAccount;
  packages: IspPackage[];
  invoices: InvoiceRecord[];
  onSwitchPackage: (newPackage: IspPackage, effectiveDate: Date) => Promise<void>;
  onPayInvoice: (invoiceId: string) => Promise<void>;
  onUpdateProfile: (updates: {
    fullName: string;
    phone: string;
    serviceAddress: string;
  }) => Promise<void>;
}

type InvoiceSortField = 'issuedDate' | 'invoiceNumber' | 'totalAmount' | 'status';

export function PackageBillingView({
  customer,
  packages,
  invoices,
  onSwitchPackage,
  onPayInvoice,
  onUpdateProfile,
}: PackageBillingViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  // Profile editing state
  const [editingProfile, setEditingProfile] = useState(false);
  const [fullName, setFullName] = useState(customer.fullName);
  const [phone, setPhone] = useState(customer.phone);
  const [serviceAddress, setServiceAddress] = useState(customer.serviceAddress);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);

  // Pro-rata package switching state
  const alternativePackages = useMemo(
    () => packages.filter((p) => p.id !== customer.packageId && p.isActive),
    [packages, customer.packageId],
  );
  const [selectedPackageId, setSelectedPackageId] = useState<string>(
    alternativePackages[0]?.id ?? packages[0]?.id ?? '',
  );
  const [effectiveDateStr, setEffectiveDateStr] = useState<string>(toIsoDate(new Date()));
  const [switchingPlan, setSwitchingPlan] = useState(false);
  const [switchSuccessMsg, setSwitchSuccessMsg] = useState<string | null>(null);

  // Invoices filtering, sorting, pagination
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | InvoiceType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<InvoiceSortField>('issuedDate');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  const selectedPackage =
    packages.find((p) => p.id === selectedPackageId) ??
    alternativePackages[0] ??
    null;

  const effectiveDateObj = useMemo(() => {
    if (!FIELD_LIMITS.isoDatePattern.test(effectiveDateStr)) {
      return new Date();
    }
    const [y, m, d] = effectiveDateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }, [effectiveDateStr]);

  const proRataPreview = useMemo(() => {
    if (!selectedPackage || selectedPackage.id === customer.packageId) return null;
    return calculateProRataChange(
      customer.monthlyRate,
      customer.packageName,
      selectedPackage,
      effectiveDateObj,
      customer.billingDay,
    );
  }, [customer, selectedPackage, effectiveDateObj]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      fullName.trim().length < FIELD_LIMITS.fullNameMin ||
      phone.trim().length < FIELD_LIMITS.phoneMin ||
      serviceAddress.trim().length < FIELD_LIMITS.addressMin
    ) {
      setProfileFeedback('Please enter valid name, phone, and service address.');
      return;
    }
    setProfileSaving(true);
    setProfileFeedback(null);
    try {
      await onUpdateProfile({ fullName, phone, serviceAddress });
      setEditingProfile(false);
      setProfileFeedback('Service contact details updated.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleConfirmSwitch = async () => {
    if (!selectedPackage || selectedPackage.id === customer.packageId) return;
    setSwitchingPlan(true);
    setSwitchSuccessMsg(null);
    try {
      await onSwitchPackage(selectedPackage, effectiveDateObj);
      setSwitchSuccessMsg(
        `Switched to ${selectedPackage.name}. Pro-rata adjustment invoice generated.`,
      );
      const nextAlt = packages.find(
        (p) => p.id !== selectedPackage.id && p.isActive,
      );
      if (nextAlt) setSelectedPackageId(nextAlt.id);
    } finally {
      setSwitchingPlan(false);
    }
  };

  const handlePayInvoice = async (invoiceId: string) => {
    setPayingId(invoiceId);
    try {
      await onPayInvoice(invoiceId);
    } finally {
      setPayingId(null);
    }
  };

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (typeFilter !== 'all' && inv.invoiceType !== typeFilter) return false;
      if (
        q &&
        !inv.invoiceNumber.toLowerCase().includes(q) &&
        !inv.billingPeriod.toLowerCase().includes(q) &&
        !inv.prorataSummary.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return sortRecords(
      filtered,
      (inv) => {
        switch (sortField) {
          case 'invoiceNumber':
            return inv.invoiceNumber;
          case 'totalAmount':
            return inv.totalAmount;
          case 'status':
            return inv.status;
          case 'issuedDate':
          default:
            return inv.issuedDate;
        }
      },
      sortDir,
    );
  }, [invoices, statusFilter, typeFilter, searchQuery, sortField, sortDir]);

  const pagedInvoices = useMemo(
    () => paginateList(filteredInvoices, page, 6),
    [filteredInvoices, page],
  );

  const inspectedInvoice =
    invoices.find((i) => i.id === selectedInvoiceId) ?? pagedInvoices.items[0] ?? null;

  const toggleSort = (field: InvoiceSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
    setPage(1);
  };

  const statusLabelClass = (status: InvoiceStatus): string => {
    switch (status) {
      case 'paid':
        return 'text-emerald-700 font-medium';
      case 'credited':
        return 'text-blue-700 font-medium';
      case 'overdue':
        return 'text-red-700 font-medium';
      case 'void':
        return 'text-slate-400 font-medium';
      case 'issued':
      default:
        return 'text-amber-700 font-medium';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Split: Active Package + Service Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500">
                  Account {customer.accountNumber} · Billing Day {customer.billingDay}
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 mt-1">
                  {customer.packageName}
                </h2>
              </div>
              <div className="text-right">
                <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
                  {formatCurrency(customer.monthlyRate)}
                </div>
                <div className="text-xs text-slate-500">per month ex. VAT</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 py-5 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500">Download Speed</div>
                <div className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-1">
                  {formatSpeed(customer.downloadMbps)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Upload Speed</div>
                <div className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-1">
                  {formatSpeed(customer.uploadMbps)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Monthly Allowance</div>
                <div className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-1">
                  {customer.dataCapGb === 0 ? 'Unlimited' : `${customer.dataCapGb} GB`}
                </div>
              </div>
            </div>

            {/* Contact & Installation Address */}
            <div className="pt-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Installation &amp; Billing Contact
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setFullName(customer.fullName);
                    setPhone(customer.phone);
                    setServiceAddress(customer.serviceAddress);
                    setEditingProfile((v) => !v);
                    setProfileFeedback(null);
                  }}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  {editingProfile ? 'Cancel' : 'Edit Contact'}
                </button>
              </div>

              {profileFeedback && (
                <div className="mb-3 text-xs text-emerald-700 font-medium">
                  {profileFeedback}
                </div>
              )}

              {editingProfile ? (
                <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">
                        Subscriber Name
                      </label>
                      <input
                        type="text"
                        required
                        minLength={FIELD_LIMITS.fullNameMin}
                        maxLength={FIELD_LIMITS.fullNameMax}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">
                        Contact Phone
                      </label>
                      <input
                        type="text"
                        required
                        minLength={FIELD_LIMITS.phoneMin}
                        maxLength={FIELD_LIMITS.phoneMax}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">
                      Premises Address
                    </label>
                    <input
                      type="text"
                      required
                      minLength={FIELD_LIMITS.addressMin}
                      maxLength={FIELD_LIMITS.addressMax}
                      value={serviceAddress}
                      onChange={(e) => setServiceAddress(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
                    >
                      {profileSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-xs text-slate-500">Subscriber</div>
                    <div className="font-medium text-slate-900 mt-0.5">
                      {customer.fullName}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Phone</div>
                    <div className="font-mono text-slate-700 mt-0.5">{customer.phone}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs text-slate-500">Service Address</div>
                    <div className="text-slate-700 mt-0.5">{customer.serviceAddress}</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Assigned Hardware Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="relative flex-1 bg-slate-100 min-h-[200px]">
            {!imgFailed ? (
              <img
                src={GATEWAY_IMAGE_PATH}
                alt="Customer Fiber Optical Network Terminal"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full lg:h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-slate-500">
                <Router className="w-8 h-8 mb-2 text-slate-400" />
                <span className="text-xs font-medium">Fiber Gateway ONT</span>
              </div>
            )}
          </div>
          <div className="p-5 border-t border-slate-200 flex items-center justify-between gap-4 text-xs">
            <div>
              <div className="font-semibold text-slate-900 text-sm">
                Assigned ONT Gateway
              </div>
              <div className="font-mono text-slate-500 mt-0.5">
                Serial: {customer.ontSerial}
              </div>
            </div>
            <div className="text-right">
              <div className="text-slate-500">Line Status</div>
              <div className="font-medium text-emerald-700 capitalize mt-0.5">
                {customer.status.replace('_', ' ')}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mid-Month Pro-Rata Package Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Change Broadband Package (Mid-Month Pro-Rata Calculator)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Preview exact daily credit and pro-rata adjustment before switching your active tier.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="effective-date" className="text-slate-600 font-medium">
              Effective Switch Date:
            </label>
            <input
              id="effective-date"
              type="date"
              value={effectiveDateStr}
              onChange={(e) => setEffectiveDateStr(e.target.value)}
              className="px-2.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {switchSuccessMsg && (
          <div className="mt-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs font-medium text-emerald-800">
            <Check className="w-4 h-4 shrink-0" />
            <span>{switchSuccessMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-5">
          {/* Package Selection Grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {packages.map((pkg) => {
              const isCurrent = pkg.id === customer.packageId;
              const isSelected = pkg.id === selectedPackage?.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  disabled={isCurrent}
                  onClick={() => {
                    setSelectedPackageId(pkg.id);
                    setSwitchSuccessMsg(null);
                  }}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    isCurrent
                      ? 'bg-slate-50 border-slate-200 opacity-70 cursor-not-allowed'
                      : isSelected
                        ? 'bg-blue-50/50 border-blue-600'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-500">{pkg.code}</span>
                    {isCurrent ? (
                      <span className="text-emerald-700 font-medium">Current Plan</span>
                    ) : isSelected ? (
                      <span className="text-blue-700 font-medium">Selected</span>
                    ) : null}
                  </div>
                  <div className="font-display font-semibold text-slate-900 mt-1">
                    {pkg.name}
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <span className="font-mono tabular-nums text-base font-bold text-slate-900">
                      {formatCurrency(pkg.monthlyPrice)}/mo
                    </span>
                    <span className="font-mono tabular-nums text-xs text-slate-600">
                      {formatSpeed(pkg.downloadMbps)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Pro-Rata Math Breakdown */}
          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
            {proRataPreview && selectedPackage ? (
              <>
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">
                    Pro-Rata Adjustment Preview
                  </div>
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <span>{customer.packageName}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-blue-700">{selectedPackage.name}</span>
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums mt-1">
                    Cycle: {proRataPreview.billingCycleStart} to {proRataPreview.billingCycleEnd} ({proRataPreview.remainingDays}/{proRataPreview.cycleDays} days remaining)
                  </div>

                  <div className="mt-4 pt-4 border-t border-slate-200 space-y-2.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">
                        Unused credit ({formatCurrency(proRataPreview.oldDailyRate)}/day × {proRataPreview.remainingDays}d)
                      </span>
                      <span className="font-mono tabular-nums font-medium text-emerald-700">
                        {formatCurrency(proRataPreview.unusedCredit)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">
                        New tier charge ({formatCurrency(proRataPreview.newDailyRate)}/day × {proRataPreview.remainingDays}d)
                      </span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {formatCurrency(proRataPreview.newPlanCharge)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 pt-2 border-t border-slate-200">
                      <span className="text-slate-600">Net Subtotal</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {formatCurrency(proRataPreview.netSubtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">VAT (20%)</span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatCurrency(proRataPreview.taxAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 text-sm font-semibold text-slate-900">
                      <span>
                        {proRataPreview.netTotal < 0 ? 'Net Account Credit' : 'Net Pro-Rata Due'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(proRataPreview.netTotal)}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={switchingPlan}
                  onClick={() => void handleConfirmSwitch()}
                  className="mt-5 w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
                >
                  {switchingPlan
                    ? 'Applying Package & Issuing Invoice...'
                    : 'Confirm Plan Switch'}
                </button>
              </>
            ) : (
              <div className="text-sm text-slate-500 py-8 text-center">
                Select another broadband tier on the left to preview mid-cycle pro-rata billing.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Invoices Ledger + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Invoices &amp; Adjustments
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search invoice #"
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 w-36"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | InvoiceStatus);
                  setPage(1);
                }}
                aria-label="Filter invoices by status"
                className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">All Statuses</option>
                <option value="issued">Issued</option>
                <option value="paid">Paid</option>
                <option value="credited">Credited</option>
                <option value="overdue">Overdue</option>
              </select>

              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as 'all' | InvoiceType);
                  setPage(1);
                }}
                aria-label="Filter invoices by type"
                className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">All Types</option>
                <option value="monthly">Monthly</option>
                <option value="prorata">Pro-Rata</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">
                    <button
                      type="button"
                      onClick={() => toggleSort('invoiceNumber')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Invoice #
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Type · Period</th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('issuedDate')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Issued
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Status
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('totalAmount')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                    >
                      Total
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pagedInvoices.items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No invoices match the selected filters.
                    </td>
                  </tr>
                ) : (
                  pagedInvoices.items.map((inv) => (
                    <tr
                      key={inv.id}
                      onClick={() => setSelectedInvoiceId(inv.id)}
                      className={`cursor-pointer transition-colors ${
                        inspectedInvoice?.id === inv.id
                          ? 'bg-blue-50/50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-5 font-mono text-xs font-medium text-slate-900">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <span className="capitalize font-medium text-slate-800">
                          {inv.invoiceType === 'prorata' ? 'Pro-Rata' : 'Monthly'}
                        </span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span>{inv.billingPeriod}</span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600">
                        {inv.issuedDate}
                      </td>
                      <td className="py-3 px-4 text-xs capitalize">
                        <span className={statusLabelClass(inv.status)}>{inv.status}</span>
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatCurrency(inv.totalAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              Showing{' '}
              {pagedInvoices.totalMatching === 0
                ? 0
                : (pagedInvoices.page - 1) * pagedInvoices.pageSize + 1}
              –
              {Math.min(
                pagedInvoices.page * pagedInvoices.pageSize,
                pagedInvoices.totalMatching,
              )}{' '}
              of {pagedInvoices.totalMatching}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!pagedInvoices.hasPrevPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md text-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!pagedInvoices.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md text-slate-700 disabled:opacity-40"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Invoice Itemized Detail Panel */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          {inspectedInvoice ? (
            <>
              <div>
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-500" />
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {inspectedInvoice.invoiceNumber}
                    </span>
                  </div>
                  <span className={`text-xs capitalize ${statusLabelClass(inspectedInvoice.status)}`}>
                    {inspectedInvoice.status}
                  </span>
                </div>

                <div className="py-4 border-b border-slate-100 space-y-1 text-xs text-slate-600">
                  <div>
                    Period: <strong className="text-slate-900">{inspectedInvoice.billingPeriod}</strong>
                  </div>
                  <div className="font-mono tabular-nums">
                    Issued: {inspectedInvoice.issuedDate} · Due: {inspectedInvoice.dueDate}
                  </div>
                  {inspectedInvoice.prorataSummary && (
                    <p className="pt-2 text-slate-700 leading-relaxed">
                      {inspectedInvoice.prorataSummary}
                    </p>
                  )}
                </div>

                <div className="py-4 space-y-2.5 text-xs">
                  {inspectedInvoice.lineItems.map((item, idx) => (
                    <div key={idx} className="flex justify-between gap-3">
                      <span className="text-slate-700">{item.description}</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900 shrink-0">
                        {formatCurrency(item.amount)}
                      </span>
                    </div>
                  ))}
                  <div className="pt-2.5 border-t border-slate-100 flex justify-between gap-3">
                    <span className="text-slate-500">Subtotal</span>
                    <span className="font-mono tabular-nums text-slate-800">
                      {formatCurrency(inspectedInvoice.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">VAT (20%)</span>
                    <span className="font-mono tabular-nums text-slate-800">
                      {formatCurrency(inspectedInvoice.taxAmount)}
                    </span>
                  </div>
                  <div className="pt-2.5 border-t border-slate-200 flex justify-between gap-3 text-sm font-bold text-slate-900">
                    <span>Total</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(inspectedInvoice.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>

              {(inspectedInvoice.status === 'issued' ||
                inspectedInvoice.status === 'overdue') && (
                <button
                  type="button"
                  disabled={payingId === inspectedInvoice.id}
                  onClick={() => void handlePayInvoice(inspectedInvoice.id)}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
                >
                  <CreditCard className="w-4 h-4" />
                  {payingId === inspectedInvoice.id
                    ? 'Processing Payment...'
                    : `Pay ${formatCurrency(inspectedInvoice.totalAmount)}`}
                </button>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">
              Select an invoice to inspect itemized line charges.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
