import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Shield,
  Ticket,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  adminFetchAllCustomers,
  adminMarkInvoiceStatus,
  adminTransitionTicket,
  adminUpdateCustomerStatus,
  createFaultTicket,
  fetchFaultTickets,
  fetchInvoices,
  fetchUsageRecordsForCustomer,
  payCustomerInvoice,
  simulateDailyUsageRecord,
  switchPackageWithProRata,
  updateCustomerProfile,
  updateOpenCustomerTicket,
} from '../services/ispDataService.ts';
import type {
  CustomerAccount,
  CustomerStatus,
  FaultTicket,
  InvoiceRecord,
  InvoiceStatus,
  IspPackage,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UsageRecord,
} from '../types/isp.ts';
import { formatCurrency, formatDataGb, formatSpeed } from '../lib/billing.ts';
import { UsageChartsPanel } from './UsageChartsPanel.tsx';
import { PackageBillingView } from './PackageBillingView.tsx';
import { FaultTicketsView } from './FaultTicketsView.tsx';
import { AdminConsoleView } from './AdminConsoleView.tsx';

type PortalRoute = 'overview' | 'usage' | 'billing' | 'tickets' | 'admin';

export function PortalShell() {
  const {
    user,
    isAdmin,
    activePortalRole,
    setActivePortalRole,
    customer,
    packages,
    loadingProfile,
    signOut,
    refreshWorkspace,
  } = useAuth();

  const [route, setRoute] = useState<PortalRoute>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [usageRecords, setUsageRecords] = useState<UsageRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [tickets, setTickets] = useState<FaultTicket[]>([]);
  const [adminCustomers, setAdminCustomers] = useState<CustomerAccount[]>([]);
  const [adminInvoices, setAdminInvoices] = useState<InvoiceRecord[]>([]);
  const [adminTickets, setAdminTickets] = useState<FaultTicket[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [simulatingUsage, setSimulatingUsage] = useState(false);

  // Enforce route guard if non-admin attempts to navigate to admin route
  useEffect(() => {
    if (route === 'admin' && !isAdmin) {
      setRoute('overview');
    }
  }, [route, isAdmin]);

  const loadPortalData = useCallback(async () => {
    if (!user || !customer) return;
    setLoadingData(true);
    try {
      const [usage, custInvoices, custTickets] = await Promise.all([
        fetchUsageRecordsForCustomer(customer.ownerUid, customer.id),
        fetchInvoices(false, customer.ownerUid),
        fetchFaultTickets(false, customer.ownerUid),
      ]);
      setUsageRecords(usage);
      setInvoices(custInvoices);
      setTickets(custTickets);

      if (isAdmin) {
        const [allCusts, allInvs, allTkts] = await Promise.all([
          adminFetchAllCustomers(),
          fetchInvoices(true, user.uid),
          fetchFaultTickets(true, user.uid),
        ]);
        setAdminCustomers(allCusts);
        setAdminInvoices(allInvs);
        setAdminTickets(allTkts);
      }
    } finally {
      setLoadingData(false);
    }
  }, [user, customer, isAdmin]);

  useEffect(() => {
    void loadPortalData();
  }, [loadPortalData]);

  const handleRoleSwitch = (nextRole: 'customer' | 'admin') => {
    if (nextRole === 'admin' && !isAdmin) return;
    setActivePortalRole(nextRole);
    setRoute(nextRole === 'admin' ? 'admin' : 'overview');
    setMobileMenuOpen(false);
  };

  const handleSimulateNextDay = async () => {
    if (!customer) return;
    setSimulatingUsage(true);
    try {
      const created = await simulateDailyUsageRecord(customer, usageRecords);
      setUsageRecords((prev) =>
        [...prev.filter((r) => r.id !== created.id), created].sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
      );
    } finally {
      setSimulatingUsage(false);
    }
  };

  const handleSwitchPackage = async (newPkg: IspPackage, effectiveDate: Date) => {
    if (!customer) return;
    await switchPackageWithProRata(customer, newPkg, effectiveDate);
    await refreshWorkspace();
    await loadPortalData();
  };

  const handlePayInvoice = async (invoiceId: string) => {
    await payCustomerInvoice(invoiceId);
    await loadPortalData();
  };

  const handleUpdateProfile = async (updates: {
    fullName: string;
    phone: string;
    serviceAddress: string;
  }) => {
    if (!customer) return;
    await updateCustomerProfile(customer.id, updates);
    await refreshWorkspace();
  };

  const handleCreateTicket = async (input: {
    category: TicketCategory;
    priority: TicketPriority;
    subject: string;
    description: string;
    diagnosticNote: string;
  }) => {
    if (!customer) return;
    await createFaultTicket(customer, input);
    await loadPortalData();
  };

  const handleUpdateOpenTicket = async (
    ticketId: string,
    updates: { priority: TicketPriority; description: string },
  ) => {
    await updateOpenCustomerTicket(ticketId, updates);
    await loadPortalData();
  };

  const handleAdminTransitionTicket = async (
    ticketId: string,
    updates: { status: TicketStatus; assignedTo: string; resolutionNotes: string },
  ) => {
    await adminTransitionTicket(ticketId, updates);
    await loadPortalData();
  };

  const handleAdminCustomerStatus = async (
    customerId: string,
    status: CustomerStatus,
  ) => {
    await adminUpdateCustomerStatus(customerId, status);
    await loadPortalData();
  };

  const handleAdminInvoiceStatus = async (
    invoiceId: string,
    status: InvoiceStatus,
  ) => {
    await adminMarkInvoiceStatus(invoiceId, status);
    await loadPortalData();
  };

  if (loadingProfile || !customer) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md w-full space-y-4">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-4 w-3/4 bg-slate-100 rounded animate-pulse" />
          <div className="text-xs text-slate-500 pt-2">
            Provisioning subscriber line and telemetry records...
          </div>
        </div>
      </div>
    );
  }

  const totalCycleTransfer = usageRecords.reduce(
    (sum, r) => sum + r.downloadGb + r.uploadGb,
    0,
  );
  const openTicketsCount = tickets.filter((t) => t.status !== 'resolved').length;
  const unpaidAmount = invoices
    .filter((i) => i.status === 'issued' || i.status === 'overdue')
    .reduce((sum, i) => sum + Math.max(0, i.totalAmount), 0);

  const routeBreadcrumb: Record<PortalRoute, string> = {
    overview: 'Subscriber Overview',
    usage: 'Usage Telemetry',
    billing: 'Package & Billing',
    tickets: 'Fault Tickets',
    admin: 'NOC Admin Console',
  };

  const customerNavItems: {
    id: PortalRoute;
    label: string;
    icon: typeof LayoutDashboard;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'usage', label: 'Usage Telemetry', icon: Activity },
    { id: 'billing', label: 'Package & Billing', icon: CreditCard },
    { id: 'tickets', label: 'Fault Tickets', icon: Ticket },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="px-6 py-5 border-b border-slate-200">
          <div className="font-display text-lg font-bold tracking-tight text-slate-900">
            InternoNet
          </div>
          <div className="text-xs text-slate-500 mt-0.5 font-mono">
            {customer.accountNumber}
          </div>
        </div>

        {/* Role Switcher for Admins */}
        {isAdmin && (
          <div className="px-4 pt-4">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => handleRoleSwitch('customer')}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activePortalRole === 'customer'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Customer
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch('admin')}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activePortalRole === 'admin'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin NOC
              </button>
            </div>
          </div>
        )}

        <nav className="flex-1 px-4 py-5 space-y-1">
          {activePortalRole === 'customer' ? (
            customerNavItems.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRoute(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })
          ) : (
            <button
              type="button"
              onClick={() => setRoute('admin')}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg bg-slate-100 text-slate-900 whitespace-nowrap"
            >
              <Shield className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Operations Console</span>
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="px-2">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {user?.displayName || customer.fullName}
            </div>
            <div className="text-xs text-slate-500 truncate">{user?.email}</div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 bg-white h-full flex flex-col justify-between p-5 z-10">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <span className="font-display text-lg font-bold text-slate-900">
                  InternoNet
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1.5 text-slate-500 hover:text-slate-900"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {isAdmin && (
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mt-4">
                  <button
                    type="button"
                    onClick={() => handleRoleSwitch('customer')}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md ${
                      activePortalRole === 'customer'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRoleSwitch('admin')}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md ${
                      activePortalRole === 'admin'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Admin NOC
                  </button>
                </div>
              )}

              <div className="mt-4 space-y-1">
                {activePortalRole === 'customer' ? (
                  customerNavItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setRoute(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                          route === item.id
                            ? 'bg-slate-100 text-slate-900'
                            : 'text-slate-600'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setRoute('admin');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg bg-slate-100 text-slate-900"
                  >
                    <Shield className="w-4 h-4 text-blue-600" />
                    <span>Operations Console</span>
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>{activePortalRole === 'admin' ? 'Admin NOC' : 'Subscriber'}</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">
                {routeBreadcrumb[route]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void loadPortalData()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {route === 'overview' && (
            <div className="space-y-6">
              {/* Subscriber Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Active Plan</div>
                  <div className="font-display text-lg font-bold text-slate-900 mt-1.5">
                    {customer.packageName}
                  </div>
                  <div className="font-mono tabular-nums text-xs text-slate-600 mt-1">
                    {formatSpeed(customer.downloadMbps)} / {formatSpeed(customer.uploadMbps)}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Cycle Data Used</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
                    {formatDataGb(totalCycleTransfer)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {customer.dataCapGb === 0
                      ? 'Unlimited monthly transfer'
                      : `of ${customer.dataCapGb} GB allowance`}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Balance Due</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
                    {formatCurrency(unpaidAmount)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {unpaidAmount > 0 ? 'Statement awaiting payment' : 'All statements settled'}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Open Faults</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
                    {openTicketsCount}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {openTicketsCount === 0
                      ? 'No active line incidents'
                      : 'Active NOC investigation'}
                  </div>
                </div>
              </div>

              <UsageChartsPanel
                customer={customer}
                records={usageRecords}
                onSimulateNextDay={handleSimulateNextDay}
                simulating={simulatingUsage}
              />
            </div>
          )}

          {route === 'usage' && (
            <UsageChartsPanel
              customer={customer}
              records={usageRecords}
              onSimulateNextDay={handleSimulateNextDay}
              simulating={simulatingUsage}
            />
          )}

          {route === 'billing' && (
            <PackageBillingView
              customer={customer}
              packages={packages}
              invoices={invoices}
              onSwitchPackage={handleSwitchPackage}
              onPayInvoice={handlePayInvoice}
              onUpdateProfile={handleUpdateProfile}
            />
          )}

          {route === 'tickets' && (
            <FaultTicketsView
              customer={customer}
              usageRecords={usageRecords}
              tickets={tickets}
              onCreateTicket={handleCreateTicket}
              onUpdateOpenTicket={handleUpdateOpenTicket}
            />
          )}

          {route === 'admin' && isAdmin && (
            <AdminConsoleView
              customers={adminCustomers}
              tickets={adminTickets}
              invoices={adminInvoices}
              onTransitionTicket={handleAdminTransitionTicket}
              onUpdateCustomerStatus={handleAdminCustomerStatus}
              onUpdateInvoiceStatus={handleAdminInvoiceStatus}
            />
          )}
        </main>
      </div>
    </div>
  );
}
