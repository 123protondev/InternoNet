import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  UserCheck,
} from 'lucide-react';
import { formatCurrency, formatSpeed } from '../lib/billing.ts';
import {
  FIELD_LIMITS,
  type CustomerAccount,
  type CustomerStatus,
  type FaultTicket,
  type InvoiceRecord,
  type InvoiceStatus,
  type SortDirection,
  type TicketPriority,
  type TicketStatus,
} from '../types/isp.ts';
import { paginateList, sortRecords } from '../services/ispDataService.ts';

const NOC_AVATAR_PATH = '/src/assets/images/avatar_noc_engineer_1797239049962.jpg';

interface AdminConsoleViewProps {
  customers: CustomerAccount[];
  tickets: FaultTicket[];
  invoices: InvoiceRecord[];
  onTransitionTicket: (
    ticketId: string,
    updates: {
      status: TicketStatus;
      assignedTo: string;
      resolutionNotes: string;
    },
  ) => Promise<void>;
  onUpdateCustomerStatus: (
    customerId: string,
    status: CustomerStatus,
  ) => Promise<void>;
  onUpdateInvoiceStatus: (
    invoiceId: string,
    status: InvoiceStatus,
  ) => Promise<void>;
}

type AdminSection = 'tickets' | 'customers' | 'invoices';

const PRIORITY_RANK: Record<TicketPriority, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export function AdminConsoleView({
  customers,
  tickets,
  invoices,
  onTransitionTicket,
  onUpdateCustomerStatus,
  onUpdateInvoiceStatus,
}: AdminConsoleViewProps) {
  const [section, setSection] = useState<AdminSection>('tickets');
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Ticket queue state
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | TicketStatus>('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketSortDir, setTicketSortDir] = useState<SortDirection>('desc');
  const [ticketPage, setTicketPage] = useState(1);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [assignEngineer, setAssignEngineer] = useState('Claire Bennett (NOC Tier 2)');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [targetStatus, setTargetStatus] = useState<TicketStatus>('in_progress');
  const [savingTicket, setSavingTicket] = useState(false);

  // Customers directory state
  const [custStatusFilter, setCustStatusFilter] = useState<'all' | CustomerStatus>('all');
  const [custSearch, setCustSearch] = useState('');
  const [custSortField, setCustSortField] = useState<'fullName' | 'monthlyRate' | 'accountNumber'>('fullName');
  const [custSortDir, setCustSortDir] = useState<SortDirection>('asc');
  const [custPage, setCustPage] = useState(1);

  // Invoices ledger state
  const [invStatusFilter, setInvStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [invSearch, setInvSearch] = useState('');
  const [invPage, setInvPage] = useState(1);

  const metrics = useMemo(() => {
    const activeCustomers = customers.filter((c) => c.status === 'active').length;
    const mrr = customers
      .filter((c) => c.status === 'active')
      .reduce((sum, c) => sum + c.monthlyRate, 0);
    const activeFaults = tickets.filter((t) => t.status !== 'resolved').length;
    const overdueInvoices = invoices.filter((i) => i.status === 'overdue').length;
    return {
      totalCustomers: customers.length,
      activeCustomers,
      mrr,
      activeFaults,
      overdueInvoices,
    };
  }, [customers, tickets, invoices]);

  // Filtered & paginated tickets
  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    const list = tickets.filter((t) => {
      if (ticketStatusFilter !== 'all' && t.status !== ticketStatusFilter) return false;
      if (
        q &&
        !t.ticketNumber.toLowerCase().includes(q) &&
        !t.customerName.toLowerCase().includes(q) &&
        !t.subject.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return sortRecords(list, (t) => PRIORITY_RANK[t.priority], ticketSortDir);
  }, [tickets, ticketStatusFilter, ticketSearch, ticketSortDir]);

  const pagedTickets = useMemo(
    () => paginateList(filteredTickets, ticketPage, 6),
    [filteredTickets, ticketPage],
  );

  const selectedTicket =
    tickets.find((t) => t.id === selectedTicketId) ?? pagedTickets.items[0] ?? null;

  const selectTicketForTriage = (t: FaultTicket) => {
    setSelectedTicketId(t.id);
    setAssignEngineer(t.assignedTo || 'Claire Bennett (NOC Tier 2)');
    setResolutionNotes(t.resolutionNotes || '');
    setTargetStatus(t.status === 'open' ? 'in_progress' : t.status);
  };

  const handleApplyTicketWorkflow = async () => {
    if (!selectedTicket) return;
    setSavingTicket(true);
    try {
      await onTransitionTicket(selectedTicket.id, {
        status: targetStatus,
        assignedTo: assignEngineer,
        resolutionNotes,
      });
    } finally {
      setSavingTicket(false);
    }
  };

  // Filtered & paginated customers
  const filteredCustomers = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (custStatusFilter !== 'all' && c.status !== custStatusFilter) return false;
      if (
        q &&
        !c.fullName.toLowerCase().includes(q) &&
        !c.accountNumber.toLowerCase().includes(q) &&
        !c.email.toLowerCase().includes(q) &&
        !c.packageName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return sortRecords(
      list,
      (c) => {
        if (custSortField === 'monthlyRate') return c.monthlyRate;
        if (custSortField === 'accountNumber') return c.accountNumber;
        return c.fullName;
      },
      custSortDir,
    );
  }, [customers, custStatusFilter, custSearch, custSortField, custSortDir]);

  const pagedCustomers = useMemo(
    () => paginateList(filteredCustomers, custPage, 7),
    [filteredCustomers, custPage],
  );

  // Filtered & paginated invoices
  const filteredInvoices = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (invStatusFilter !== 'all' && inv.status !== invStatusFilter) return false;
      if (
        q &&
        !inv.invoiceNumber.toLowerCase().includes(q) &&
        !inv.billingPeriod.toLowerCase().includes(q) &&
        !inv.customerId.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [invoices, invStatusFilter, invSearch]);

  const pagedInvoices = useMemo(
    () => paginateList(filteredInvoices, invPage, 8),
    [filteredInvoices, invPage],
  );

  const allowedNextStatuses = (current: TicketStatus): TicketStatus[] => {
    if (current === 'open') return ['open', 'in_progress', 'resolved'];
    if (current === 'in_progress') return ['in_progress', 'resolved'];
    return ['resolved', 'in_progress'];
  };

  return (
    <div className="space-y-6">
      {/* NOC Operations Summary + Duty Lead */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Subscribers</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
              {metrics.totalCustomers}
            </div>
            <div className="text-xs text-emerald-700 font-medium mt-1">
              {metrics.activeCustomers} active lines
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Monthly Revenue</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
              {formatCurrency(metrics.mrr)}
            </div>
            <div className="text-xs text-slate-500 mt-1">Active MRR ex. VAT</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Active Faults</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
              {metrics.activeFaults}
            </div>
            <div className="text-xs text-amber-700 font-medium mt-1">
              Open &amp; in progress
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Overdue Bills</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
              {metrics.overdueInvoices}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {invoices.length} total statements
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-4">
          <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
            {!avatarFailed ? (
              <img
                src={NOC_AVATAR_PATH}
                alt="NOC Duty Engineer"
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                <UserCheck className="w-6 h-6" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs text-slate-500">Duty NOC Lead</div>
            <div className="text-sm font-semibold text-slate-900 truncate">
              Claire Bennett
            </div>
            <div className="text-xs text-slate-600 mt-0.5 truncate">
              Core XGS-PON &amp; Tier-2 Escalations
            </div>
          </div>
        </div>
      </div>

      {/* Admin Sub-Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setSection('tickets')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              section === 'tickets'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Fault Ticket Queue ({tickets.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('customers')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              section === 'customers'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Subscribers ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('invoices')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              section === 'invoices'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Billing Ledger ({invoices.length})
          </button>
        </div>
      </div>

      {/* SECTION 1: NOC FAULT QUEUE */}
      {section === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setTicketStatusFilter(st);
                      setTicketPage(1);
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      ticketStatusFilter === st
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st === 'all'
                      ? 'All'
                      : st === 'in_progress'
                        ? 'In Progress'
                        : st.charAt(0).toUpperCase() + st.slice(1)}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ticketSearch}
                  onChange={(e) => {
                    setTicketSearch(e.target.value);
                    setTicketPage(1);
                  }}
                  placeholder="Search ticket or customer"
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 w-48"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Ticket</th>
                    <th className="py-3 px-4">Subscriber</th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() =>
                          setTicketSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
                        }
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Priority
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {pagedTickets.items.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-500">
                        No tickets match the current queue filters.
                      </td>
                    </tr>
                  ) : (
                    pagedTickets.items.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => selectTicketForTriage(t)}
                        className={`cursor-pointer transition-colors ${
                          selectedTicket?.id === t.id ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                          {t.ticketNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-xs font-medium text-slate-900">
                            {t.customerName}
                          </div>
                          <div className="text-xs text-slate-500 max-w-[200px] truncate">
                            {t.subject}
                          </div>
                        </td>
                        <td
                          className={`py-3 px-4 text-xs capitalize ${
                            t.priority === 'critical'
                              ? 'text-red-700 font-semibold'
                              : t.priority === 'high'
                                ? 'text-amber-700 font-medium'
                                : 'text-slate-700'
                          }`}
                        >
                          {t.priority}
                        </td>
                        <td
                          className={`py-3 px-5 text-xs whitespace-nowrap font-medium ${
                            t.status === 'resolved'
                              ? 'text-emerald-700'
                              : t.status === 'in_progress'
                                ? 'text-blue-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {t.status === 'in_progress'
                            ? 'In Progress'
                            : t.status.charAt(0).toUpperCase() + t.status.slice(1)}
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
                {pagedTickets.totalMatching === 0
                  ? 0
                  : (pagedTickets.page - 1) * pagedTickets.pageSize + 1}
                –
                {Math.min(
                  pagedTickets.page * pagedTickets.pageSize,
                  pagedTickets.totalMatching,
                )}{' '}
                of {pagedTickets.totalMatching}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!pagedTickets.hasPrevPage}
                  onClick={() => setTicketPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={!pagedTickets.hasNextPage}
                  onClick={() => setTicketPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* NOC Workflow Editor */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            {selectedTicket ? (
              <>
                <div className="pb-3 border-b border-slate-100">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span className="font-mono font-semibold text-slate-900">
                      {selectedTicket.ticketNumber}
                    </span>
                    <span>{selectedTicket.customerName}</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {selectedTicket.subject}
                  </h3>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    {selectedTicket.description}
                  </p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-700">
                  {selectedTicket.diagnosticNote}
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Assigned Engineer
                    </label>
                    <select
                      value={assignEngineer}
                      onChange={(e) => setAssignEngineer(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="Claire Bennett (NOC Tier 2)">
                        Claire Bennett (NOC Tier 2)
                      </option>
                      <option value="Devon Patel (Field Ops)">
                        Devon Patel (Field Ops)
                      </option>
                      <option value="Marcus Hale (Core Routing)">
                        Marcus Hale (Core Routing)
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Workflow Status Transition
                    </label>
                    <select
                      value={targetStatus}
                      onChange={(e) => setTargetStatus(e.target.value as TicketStatus)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {allowedNextStatuses(selectedTicket.status).map((st) => (
                        <option key={st} value={st}>
                          {st === 'in_progress'
                            ? 'In Progress'
                            : st.charAt(0).toUpperCase() + st.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Resolution / Engineering Notes
                    </label>
                    <textarea
                      rows={3}
                      maxLength={FIELD_LIMITS.resolutionNotesMax}
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder="Document line diagnostics, OLT adjustments, or field dispatch."
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingTicket}
                    onClick={() => void handleApplyTicketWorkflow()}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
                  >
                    {savingTicket ? 'Updating Ticket...' : 'Update Ticket Workflow'}
                  </button>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                Select a fault ticket from the queue to assign or resolve it.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: CUSTOMERS DIRECTORY */}
      {section === 'customers' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'active', 'suspended', 'pending_install'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setCustStatusFilter(st);
                    setCustPage(1);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    custStatusFilter === st
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all'
                    ? 'All'
                    : st === 'pending_install'
                      ? 'Pending Install'
                      : st.charAt(0).toUpperCase() + st.slice(1)}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={custSearch}
                onChange={(e) => {
                  setCustSearch(e.target.value);
                  setCustPage(1);
                }}
                placeholder="Search subscriber, account, plan"
                className="pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 w-64"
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
                      onClick={() => {
                        setCustSortField('accountNumber');
                        setCustSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                      }}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Account #
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => {
                        setCustSortField('fullName');
                        setCustSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                      }}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Subscriber
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Package &amp; Tier Speed</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setCustSortField('monthlyRate');
                        setCustSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                      }}
                      className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                    >
                      MRR
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-6 text-right">Account Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pagedCustomers.items.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-6 font-mono text-xs text-slate-900">
                      {c.accountNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 text-xs">{c.fullName}</div>
                      <div className="text-xs text-slate-500">{c.email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      <div>{c.packageName}</div>
                      <div className="font-mono text-slate-500">
                        {formatSpeed(c.downloadMbps)} · {c.ontSerial}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {formatCurrency(c.monthlyRate)}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <select
                        value={c.status}
                        aria-label={`Change account status for ${c.fullName}`}
                        onChange={(e) =>
                          void onUpdateCustomerStatus(c.id, e.target.value as CustomerStatus)
                        }
                        className={`px-2.5 py-1 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg ${
                          c.status === 'active'
                            ? 'text-emerald-700'
                            : c.status === 'suspended'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                        <option value="pending_install">Pending Install</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              Showing{' '}
              {pagedCustomers.totalMatching === 0
                ? 0
                : (pagedCustomers.page - 1) * pagedCustomers.pageSize + 1}
              –
              {Math.min(
                pagedCustomers.page * pagedCustomers.pageSize,
                pagedCustomers.totalMatching,
              )}{' '}
              of {pagedCustomers.totalMatching}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!pagedCustomers.hasPrevPage}
                onClick={() => setCustPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!pagedCustomers.hasNextPage}
                onClick={() => setCustPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md disabled:opacity-40"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: ADMIN INVOICE LEDGER */}
      {section === 'invoices' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                value={invStatusFilter}
                onChange={(e) => {
                  setInvStatusFilter(e.target.value as 'all' | InvoiceStatus);
                  setInvPage(1);
                }}
                aria-label="Filter billing ledger by status"
                className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="all">All Statuses</option>
                <option value="issued">Issued</option>
                <option value="paid">Paid</option>
                <option value="credited">Credited</option>
                <option value="overdue">Overdue</option>
                <option value="void">Void</option>
              </select>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={invSearch}
                onChange={(e) => {
                  setInvSearch(e.target.value);
                  setInvPage(1);
                }}
                placeholder="Search invoice # or period"
                className="pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg w-60"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Invoice #</th>
                  <th className="py-3 px-4">Type · Period</th>
                  <th className="py-3 px-4">Issued</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-6 text-right">Status Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pagedInvoices.items.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-6 font-mono text-xs font-medium text-slate-900">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      <span className="font-medium">
                        {inv.invoiceType === 'prorata' ? 'Pro-Rata' : 'Monthly'}
                      </span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span>{inv.billingPeriod}</span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600">
                      {inv.issuedDate}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {formatCurrency(inv.totalAmount)}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <select
                        value={inv.status}
                        aria-label={`Update invoice ${inv.invoiceNumber} status`}
                        onChange={(e) =>
                          void onUpdateInvoiceStatus(inv.id, e.target.value as InvoiceStatus)
                        }
                        className="px-2.5 py-1 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
                      >
                        <option value="issued">Issued</option>
                        <option value="paid">Paid</option>
                        <option value="credited">Credited</option>
                        <option value="overdue">Overdue</option>
                        <option value="void">Void</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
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
                onClick={() => setInvPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!pagedInvoices.hasNextPage}
                onClick={() => setInvPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md disabled:opacity-40"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
