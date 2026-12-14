import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
} from 'lucide-react';
import {
  FIELD_LIMITS,
  type CustomerAccount,
  type FaultTicket,
  type SortDirection,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
  type UsageRecord,
} from '../types/isp.ts';
import { paginateList, sortRecords } from '../services/ispDataService.ts';

interface FaultTicketsViewProps {
  customer: CustomerAccount;
  usageRecords: UsageRecord[];
  tickets: FaultTicket[];
  onCreateTicket: (input: {
    category: TicketCategory;
    priority: TicketPriority;
    subject: string;
    description: string;
    diagnosticNote: string;
  }) => Promise<void>;
  onUpdateOpenTicket: (
    ticketId: string,
    updates: { priority: TicketPriority; description: string },
  ) => Promise<void>;
}

type TicketSortField = 'ticketNumber' | 'priority' | 'status' | 'category';

const PRIORITY_RANK: Record<TicketPriority, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export function FaultTicketsView({
  customer,
  usageRecords,
  tickets,
  onCreateTicket,
  onUpdateOpenTicket,
}: FaultTicketsViewProps) {
  const [showNewForm, setShowNewForm] = useState(false);
  const [category, setCategory] = useState<TicketCategory>('connection_drop');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Filter / Sort / Pagination
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TicketPriority>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<TicketSortField>('ticketNumber');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);

  // Selected ticket inspection & customer open-ticket editing
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingOpenId, setEditingOpenId] = useState<string | null>(null);
  const [editPriority, setEditPriority] = useState<TicketPriority>('medium');
  const [editDescription, setEditDescription] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const latestDiagnosticNote = useMemo(() => {
    const latest = usageRecords[usageRecords.length - 1];
    if (!latest) {
      return `ONT ${customer.ontSerial} · Tier ${customer.downloadMbps} Mbps`;
    }
    return `ONT ${customer.ontSerial} · Latency ${latest.avgLatencyMs.toFixed(1)}ms · Loss ${latest.packetLossPct.toFixed(2)}%`;
  }, [customer, usageRecords]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (subject.trim().length < FIELD_LIMITS.subjectMin) {
      setFormError('Subject must be at least 3 characters.');
      return;
    }
    if (description.trim().length < FIELD_LIMITS.descriptionMin) {
      setFormError('Description must be at least 5 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateTicket({
        category,
        priority,
        subject,
        description,
        diagnosticNote: latestDiagnosticNote,
      });
      setSubject('');
      setDescription('');
      setShowNewForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveOpenEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOpenId || editDescription.trim().length < FIELD_LIMITS.descriptionMin) return;
    setSavingEdit(true);
    try {
      await onUpdateOpenTicket(editingOpenId, {
        priority: editPriority,
        description: editDescription,
      });
      setEditingOpenId(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (
        q &&
        !t.ticketNumber.toLowerCase().includes(q) &&
        !t.subject.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return sortRecords(
      filtered,
      (t) => {
        switch (sortField) {
          case 'priority':
            return PRIORITY_RANK[t.priority];
          case 'status':
            return t.status;
          case 'category':
            return t.category;
          case 'ticketNumber':
          default:
            return t.ticketNumber;
        }
      },
      sortDir,
    );
  }, [tickets, statusFilter, priorityFilter, searchQuery, sortField, sortDir]);

  const paged = useMemo(
    () => paginateList(filteredTickets, page, 6),
    [filteredTickets, page],
  );

  const selectedTicket =
    tickets.find((t) => t.id === selectedId) ?? paged.items[0] ?? null;

  const toggleSort = (field: TicketSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
    setPage(1);
  };

  const statusTextClass = (status: TicketStatus) => {
    switch (status) {
      case 'resolved':
        return 'text-emerald-700 font-medium';
      case 'in_progress':
        return 'text-blue-700 font-medium';
      case 'open':
      default:
        return 'text-amber-700 font-medium';
    }
  };

  const priorityTextClass = (prio: TicketPriority) => {
    switch (prio) {
      case 'critical':
        return 'text-red-700 font-semibold';
      case 'high':
        return 'text-amber-700 font-medium';
      case 'medium':
        return 'text-slate-800 font-medium';
      case 'low':
      default:
        return 'text-slate-500';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Action Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Service Fault Desk
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Log line drops, speed degradation, or hardware issues directly to InternoNet NOC engineers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {showNewForm ? 'Close Fault Form' : 'Log Fault Ticket'}
        </button>
      </div>

      {/* Log New Fault Form */}
      {showNewForm && (
        <form
          onSubmit={(e) => void handleCreateSubmit(e)}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="font-display text-base font-semibold text-slate-900">
              New Fault Report
            </h3>
            <span className="font-mono text-xs text-slate-500">
              Attached telemetry: {latestDiagnosticNote}
            </span>
          </div>

          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fault Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="connection_drop">Connection Drops / PPPoE Flap</option>
                <option value="slow_speed">Throughput Below Tier Speed</option>
                <option value="hardware">ONT / Router Hardware Issue</option>
                <option value="billing">Billing &amp; Invoice Query</option>
                <option value="installation">Premises Cabling / Install</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Priority Level
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="low">Low — Minor / Informational</option>
                <option value="medium">Medium — Degraded Performance</option>
                <option value="high">High — Frequent Disconnects</option>
                <option value="critical">Critical — Total Outage</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Subject Summary
            </label>
            <input
              type="text"
              required
              minLength={FIELD_LIMITS.subjectMin}
              maxLength={FIELD_LIMITS.subjectMax}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Optical link drops during evening peak hours"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Fault Description &amp; Observed Symptoms
            </label>
            <textarea
              rows={3}
              required
              minLength={FIELD_LIMITS.descriptionMin}
              maxLength={FIELD_LIMITS.descriptionMax}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe ONT LED state, wired speed-test results, and timestamps."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? 'Submitting Ticket...' : 'Submit Fault Ticket'}
            </button>
          </div>
        </form>
      )}

      {/* Tickets Table + Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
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

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search faults..."
                  className="pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 w-36"
                />
              </div>
              <select
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value as 'all' | TicketPriority);
                  setPage(1);
                }}
                aria-label="Filter tickets by priority"
                className="px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="all">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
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
                      onClick={() => toggleSort('ticketNumber')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Ticket
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('priority')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Priority
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-5">
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Status
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paged.items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500">
                      No fault tickets found. Log a ticket above if you need NOC support.
                    </td>
                  </tr>
                ) : (
                  paged.items.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => {
                        setSelectedId(t.id);
                        setEditingOpenId(null);
                      }}
                      className={`cursor-pointer transition-colors ${
                        selectedTicket?.id === t.id ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                        {t.ticketNumber}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-800 max-w-[220px] truncate">
                        {t.subject}
                      </td>
                      <td className={`py-3 px-4 text-xs capitalize ${priorityTextClass(t.priority)}`}>
                        {t.priority}
                      </td>
                      <td className={`py-3 px-5 text-xs whitespace-nowrap ${statusTextClass(t.status)}`}>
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
              Showing {paged.totalMatching === 0 ? 0 : (paged.page - 1) * paged.pageSize + 1}–
              {Math.min(paged.page * paged.pageSize, paged.totalMatching)} of {paged.totalMatching}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!paged.hasPrevPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md text-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!paged.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-md text-slate-700 disabled:opacity-40"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Ticket Workflow & Details Inspector */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          {selectedTicket ? (
            <div className="space-y-5">
              <div className="pb-4 border-b border-slate-100">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                  <span className="font-mono font-medium text-slate-900">
                    {selectedTicket.ticketNumber}
                  </span>
                  <span className="capitalize">
                    {selectedTicket.category.replace('_', ' ')}
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {selectedTicket.subject}
                </h3>
              </div>

              {/* Workflow Stepper */}
              <div>
                <div className="text-xs font-medium text-slate-500 mb-2.5">
                  Resolution Workflow
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {(['open', 'in_progress', 'resolved'] as TicketStatus[]).map((step, i) => {
                    const order: Record<TicketStatus, number> = {
                      open: 0,
                      in_progress: 1,
                      resolved: 2,
                    };
                    const reached = order[selectedTicket.status] >= i;
                    return (
                      <div
                        key={step}
                        className={`p-2.5 rounded-lg border ${
                          reached
                            ? 'bg-blue-50/50 border-blue-600 text-slate-900 font-medium'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span>
                            {step === 'in_progress'
                              ? 'In Progress'
                              : step.charAt(0).toUpperCase() + step.slice(1)}
                          </span>
                          {reached && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {editingOpenId === selectedTicket.id ? (
                <form onSubmit={(e) => void handleSaveOpenEdit(e)} className="space-y-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Priority</label>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as TicketPriority)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Description</label>
                    <textarea
                      rows={3}
                      required
                      minLength={FIELD_LIMITS.descriptionMin}
                      maxLength={FIELD_LIMITS.descriptionMax}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingOpenId(null)}
                      className="px-3 py-1.5 text-xs text-slate-700 border border-slate-200 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg"
                    >
                      {savingEdit ? 'Saving...' : 'Save Update'}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                      <span>Description</span>
                      {selectedTicket.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOpenId(selectedTicket.id);
                            setEditPriority(selectedTicket.priority);
                            setEditDescription(selectedTicket.description);
                          }}
                          className="font-medium text-blue-600 hover:text-blue-700"
                        >
                          Edit Open Ticket
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {selectedTicket.description}
                    </p>
                  </div>

                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
                    <div className="text-slate-500">Diagnostic Snapshot</div>
                    <div className="font-mono text-slate-800">
                      {selectedTicket.diagnosticNote}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 text-xs space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Assigned Engineer</span>
                      <span className="font-medium text-slate-900">
                        {selectedTicket.assignedTo || 'Pending NOC Triage'}
                      </span>
                    </div>
                    {selectedTicket.resolutionNotes && (
                      <div>
                        <div className="text-slate-500 mb-1">NOC Engineering Notes</div>
                        <p className="text-slate-700 leading-relaxed">
                          {selectedTicket.resolutionNotes}
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="py-16 text-center text-sm text-slate-500">
              Select a fault ticket to track its NOC status and engineering notes.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
