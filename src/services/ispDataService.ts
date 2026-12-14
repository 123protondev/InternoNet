import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { calculateProRataChange, toIsoDate } from '../lib/billing.ts';
import { buildSimulatedUsageRecord, DEFAULT_ISP_PACKAGES } from '../lib/ispCatalog.ts';
import {
  FIELD_LIMITS,
  type CustomerAccount,
  type CustomerStatus,
  type FaultTicket,
  type InvoiceRecord,
  type InvoiceStatus,
  type InvoiceType,
  type IspPackage,
  type ProRataCalculation,
  type QueryPaginationState,
  type SortDirection,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
  type UsageRecord,
} from '../types/isp.ts';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, FIELD_LIMITS.idMax);
}

function clampText(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export async function checkAdminRole(user: User): Promise<boolean> {
  if (
    user.emailVerified &&
    user.email?.toLowerCase() === 'willjackson541@gmail.com'
  ) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    // Non-admins querying their own non-existent admin doc succeed with exists() == false,
    // but guard defensively against transient errors.
    console.warn('Admin role lookup check:', error);
    return false;
  }
}

export async function fetchPackagesCatalog(canSeed: boolean): Promise<IspPackage[]> {
  const path = 'packages';
  try {
    const snap = await getDocs(query(collection(db, path), limit(25)));
    if (snap.empty) {
      if (canSeed) {
        const batch = writeBatch(db);
        for (const pkg of DEFAULT_ISP_PACKAGES) {
          batch.set(doc(db, path, pkg.id), pkg);
        }
        await batch.commit();
      }
      return DEFAULT_ISP_PACKAGES;
    }
    const loaded = snap.docs.map((d) => d.data() as IspPackage);
    return loaded.sort((a, b) => a.monthlyPrice - b.monthlyPrice);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function ensureCustomerProvisioned(
  user: User,
  packages: IspPackage[],
  isAdmin: boolean,
): Promise<CustomerAccount> {
  const customerPath = `customers/${user.uid}`;
  let existingCustomer: CustomerAccount | null = null;

  try {
    const snap = await getDoc(doc(db, 'customers', user.uid));
    if (snap.exists()) {
      existingCustomer = { id: snap.id, ...(snap.data() as Omit<CustomerAccount, 'id'>) };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, customerPath);
  }

  if (!existingCustomer) {
    const defaultPkg =
      packages.find((p) => p.id === 'pkg_fiber_500') ?? packages[0] ?? DEFAULT_ISP_PACKAGES[1];

    const numericSuffix = String(
      100000 +
        (Array.from(user.uid).reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 899999),
    );
    const ontSuffix = user.uid.slice(0, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X');

    const newCustomerPayload = {
      ownerUid: user.uid,
      accountNumber: `SS-${numericSuffix}`,
      fullName: clampText(user.displayName || 'InternoNet Subscriber', FIELD_LIMITS.fullNameMax),
      email: clampText(user.email || 'subscriber@internonet.net', 160),
      phone: '+44 20 7946 0821',
      serviceAddress: '42 Horizon Exchange Way, Manchester M1 4BT',
      packageId: defaultPkg.id,
      packageName: defaultPkg.name,
      downloadMbps: defaultPkg.downloadMbps,
      uploadMbps: defaultPkg.uploadMbps,
      dataCapGb: defaultPkg.dataCapGb,
      monthlyRate: defaultPkg.monthlyPrice,
      status: 'active' as CustomerStatus,
      ontSerial: `SS-ONT-${ontSuffix}`,
      billingDay: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'customers', user.uid), newCustomerPayload);

      const batch = writeBatch(db);

      // Seed 14 days of simulated daily usage telemetry
      const today = new Date();
      for (let i = 13; i >= 0; i -= 1) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        const rec = buildSimulatedUsageRecord(
          user.uid,
          user.uid,
          d,
          defaultPkg.downloadMbps,
          defaultPkg.dataCapGb,
        );
        const recId = sanitizeId(`u_${user.uid.slice(0, 12)}_${rec.date}`);
        batch.set(doc(db, 'usageRecords', recId), {
          ...rec,
          createdAt: serverTimestamp(),
        });
      }

      // Seed current monthly statement
      const cycleStart = new Date(today.getFullYear(), today.getMonth(), 1);
      const due = new Date(today.getFullYear(), today.getMonth(), 15);
      const monthLabel = today.toLocaleDateString('en-GB', {
        month: 'long',
        year: 'numeric',
      });
      const subtotal = defaultPkg.monthlyPrice;
      const taxAmount = Number((subtotal * 0.2).toFixed(2));
      const totalAmount = Number((subtotal + taxAmount).toFixed(2));
      const invId = sanitizeId(`inv_${user.uid.slice(0, 10)}_${toIsoDate(cycleStart)}`);

      batch.set(doc(db, 'invoices', invId), {
        customerId: user.uid,
        ownerUid: user.uid,
        invoiceNumber: `INV-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}-01`,
        invoiceType: 'monthly' as InvoiceType,
        billingPeriod: monthLabel,
        issuedDate: toIsoDate(cycleStart),
        dueDate: toIsoDate(due),
        status: 'issued' as InvoiceStatus,
        subtotal,
        taxAmount,
        totalAmount,
        prorataSummary: '',
        lineItems: [
          {
            description: `${defaultPkg.name} (${defaultPkg.downloadMbps} Mbps) Monthly Plan`,
            amount: subtotal,
          },
        ],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      const createdSnap = await getDoc(doc(db, 'customers', user.uid));
      existingCustomer = {
        id: createdSnap.id,
        ...(createdSnap.data() as Omit<CustomerAccount, 'id'>),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, customerPath);
    }
  }

  if (isAdmin) {
    await ensureAdminSampleDataSeeded(packages);
  }

  return existingCustomer;
}

async function ensureAdminSampleDataSeeded(packages: IspPackage[]): Promise<void> {
  try {
    const sampleCheck = await getDoc(doc(db, 'customers', 'cust_sarah_chen'));
    if (sampleCheck.exists()) return;

    const pkg150 = packages.find((p) => p.id === 'pkg_fiber_150') ?? DEFAULT_ISP_PACKAGES[0];
    const pkg500 = packages.find((p) => p.id === 'pkg_fiber_500') ?? DEFAULT_ISP_PACKAGES[1];
    const pkg1000 = packages.find((p) => p.id === 'pkg_fiber_1000') ?? DEFAULT_ISP_PACKAGES[2];
    const pkg2500 = packages.find((p) => p.id === 'pkg_biz_2500') ?? DEFAULT_ISP_PACKAGES[3];

    const sampleCustomers = [
      {
        id: 'cust_sarah_chen',
        ownerUid: 'demo_uid_sarah_chen',
        accountNumber: 'SS-402918',
        fullName: 'Sarah Chen',
        email: 'sarah.chen@example.net',
        phone: '+44 161 496 0214',
        serviceAddress: '18 Foundry Wharf, Salford M3 5EQ',
        pkg: pkg1000,
        status: 'active' as CustomerStatus,
        ontSerial: 'SS-ONT-9941A',
        billingDay: 1,
      },
      {
        id: 'cust_marcus_vance',
        ownerUid: 'demo_uid_marcus_vance',
        accountNumber: 'SS-518204',
        fullName: 'Marcus Vance',
        email: 'm.vance@northgate-studio.co.uk',
        phone: '+44 113 496 0844',
        serviceAddress: '7 Aire Street Suites, Leeds LS1 4HT',
        pkg: pkg2500,
        status: 'active' as CustomerStatus,
        ontSerial: 'SS-ONT-7820X',
        billingDay: 5,
      },
      {
        id: 'cust_elena_rostova',
        ownerUid: 'demo_uid_elena_rostova',
        accountNumber: 'SS-629031',
        fullName: 'Elena Rostova',
        email: 'elena.r@example.org',
        phone: '+44 151 496 0509',
        serviceAddress: '93 Albert Dock Terrace, Liverpool L3 4AF',
        pkg: pkg500,
        status: 'suspended' as CustomerStatus,
        ontSerial: 'SS-ONT-4410B',
        billingDay: 10,
      },
      {
        id: 'cust_liam_oconnor',
        ownerUid: 'demo_uid_liam_oconnor',
        accountNumber: 'SS-773190',
        fullName: 'Liam OConnor',
        email: 'liam.oconnor@example.com',
        phone: '+44 114 496 0332',
        serviceAddress: '12 Kelham Mill Lane, Sheffield S3 8RY',
        pkg: pkg150,
        status: 'pending_install' as CustomerStatus,
        ontSerial: 'SS-ONT-3108C',
        billingDay: 15,
      },
    ];

    const today = new Date();
    const cycleStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const dueDate = new Date(today.getFullYear(), today.getMonth(), 15);
    const monthLabel = today.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

    const customerBatch = writeBatch(db);

    for (const c of sampleCustomers) {
      customerBatch.set(doc(db, 'customers', c.id), {
        ownerUid: c.ownerUid,
        accountNumber: c.accountNumber,
        fullName: c.fullName,
        email: c.email,
        phone: c.phone,
        serviceAddress: c.serviceAddress,
        packageId: c.pkg.id,
        packageName: c.pkg.name,
        downloadMbps: c.pkg.downloadMbps,
        uploadMbps: c.pkg.uploadMbps,
        dataCapGb: c.pkg.dataCapGb,
        monthlyRate: c.pkg.monthlyPrice,
        status: c.status,
        ontSerial: c.ontSerial,
        billingDay: c.billingDay,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await customerBatch.commit();

    const batch = writeBatch(db);

    for (const c of sampleCustomers) {
      // Add 5 days of usage for each sample customer
      for (let i = 4; i >= 0; i -= 1) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        const rec = buildSimulatedUsageRecord(
          c.id,
          c.ownerUid,
          d,
          c.pkg.downloadMbps,
          c.pkg.dataCapGb,
        );
        batch.set(doc(db, 'usageRecords', `u_${c.id}_${rec.date}`), {
          ...rec,
          createdAt: serverTimestamp(),
        });
      }

      const sub = c.pkg.monthlyPrice;
      const tax = Number((sub * 0.2).toFixed(2));
      const total = Number((sub + tax).toFixed(2));
      batch.set(doc(db, 'invoices', `inv_${c.id}_current`), {
        customerId: c.id,
        ownerUid: c.ownerUid,
        invoiceNumber: `INV-${c.accountNumber.slice(3)}`,
        invoiceType: 'monthly' as InvoiceType,
        billingPeriod: monthLabel,
        issuedDate: toIsoDate(cycleStart),
        dueDate: toIsoDate(dueDate),
        status: c.status === 'suspended' ? ('overdue' as InvoiceStatus) : ('paid' as InvoiceStatus),
        subtotal: sub,
        taxAmount: tax,
        totalAmount: total,
        prorataSummary: '',
        lineItems: [{ description: `${c.pkg.name} Monthly Subscription`, amount: sub }],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Seed sample fault tickets covering open, in_progress, resolved
    const tickets = [
      {
        id: 'tkt_1041',
        customerId: 'cust_sarah_chen',
        ownerUid: 'demo_uid_sarah_chen',
        ticketNumber: 'FLT-1041',
        customerName: 'Sarah Chen',
        category: 'connection_drop' as TicketCategory,
        priority: 'high' as TicketPriority,
        status: 'open' as TicketStatus,
        subject: 'Intermittent PPPoE drops after 22:00 GMT',
        description:
          'Optical link stays green on ONT, however PPPoE session resets twice nightly around 22:15.',
        assignedTo: '',
        resolutionNotes: '',
        diagnosticNote: 'ONT Rx optical power -19.4 dBm · BNG session flap detected',
      },
      {
        id: 'tkt_1038',
        customerId: 'cust_marcus_vance',
        ownerUid: 'demo_uid_marcus_vance',
        ticketNumber: 'FLT-1038',
        customerName: 'Marcus Vance',
        category: 'slow_speed' as TicketCategory,
        priority: 'critical' as TicketPriority,
        status: 'in_progress' as TicketStatus,
        subject: 'Upstream throughput capped near 900 Mbps on 2.5G port',
        description:
          'Download reaches 2.3 Gbps consistently, but upload caps at 920 Mbps on SFP+ interface.',
        assignedTo: 'Claire Bennett (NOC Tier 2)',
        resolutionNotes: 'Re-provisioning QoS shaper profile on Leeds OLT slot 3/2.',
        diagnosticNote: 'OLT profile mismatch suspected on XGS-PON UNI-1',
      },
      {
        id: 'tkt_1032',
        customerId: 'cust_elena_rostova',
        ownerUid: 'demo_uid_elena_rostova',
        ticketNumber: 'FLT-1032',
        customerName: 'Elena Rostova',
        category: 'billing' as TicketCategory,
        priority: 'medium' as TicketPriority,
        status: 'open' as TicketStatus,
        subject: 'Requesting grace extension before account suspension lift',
        description:
          'Card expired earlier this week; new card added and requesting manual invoice re-run.',
        assignedTo: '',
        resolutionNotes: '',
        diagnosticNote: 'Account status: suspended · 1 overdue invoice',
      },
      {
        id: 'tkt_1025',
        customerId: 'cust_liam_oconnor',
        ownerUid: 'demo_uid_liam_oconnor',
        ticketNumber: 'FLT-1025',
        customerName: 'Liam OConnor',
        category: 'installation' as TicketCategory,
        priority: 'low' as TicketPriority,
        status: 'resolved' as TicketStatus,
        subject: 'Confirm external splice box wall mount location',
        description:
          'Need technician to route fiber entry along east brickwork near utility meter.',
        assignedTo: 'Devon Patel (Field Ops)',
        resolutionNotes: 'Survey completed and conduit route approved for installation slot.',
        diagnosticNote: 'Pre-install site survey verified',
      },
    ];

    for (const t of tickets) {
      batch.set(doc(db, 'tickets', t.id), {
        ...t,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'customers');
  }
}

export async function fetchCustomerAccount(customerId: string): Promise<CustomerAccount | null> {
  const path = `customers/${customerId}`;
  try {
    const snap = await getDoc(doc(db, 'customers', customerId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<CustomerAccount, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateCustomerProfile(
  customerId: string,
  updates: { fullName: string; phone: string; serviceAddress: string },
): Promise<void> {
  const path = `customers/${customerId}`;
  try {
    await updateDoc(doc(db, 'customers', customerId), {
      fullName: clampText(updates.fullName, FIELD_LIMITS.fullNameMax),
      phone: clampText(updates.phone, FIELD_LIMITS.phoneMax),
      serviceAddress: clampText(updates.serviceAddress, FIELD_LIMITS.addressMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUsageRecordsForCustomer(
  ownerUid: string,
  customerId: string,
): Promise<UsageRecord[]> {
  const path = 'usageRecords';
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', ownerUid),
      limit(120),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<UsageRecord, 'id'>) }))
      .filter((r) => r.customerId === customerId)
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function simulateDailyUsageRecord(
  customer: CustomerAccount,
  existingRecords: UsageRecord[],
): Promise<UsageRecord> {
  const path = 'usageRecords';
  const latestDateStr = existingRecords.length
    ? existingRecords[existingRecords.length - 1].date
    : toIsoDate(new Date());

  const [y, m, d] = latestDateStr.split('-').map(Number);
  const nextDate = new Date(y, m - 1, d + 1);
  const rec = buildSimulatedUsageRecord(
    customer.id,
    customer.ownerUid,
    nextDate,
    customer.downloadMbps,
    customer.dataCapGb,
  );
  const recId = sanitizeId(`u_${customer.id.slice(0, 12)}_${rec.date}`);

  try {
    await setDoc(doc(db, path, recId), {
      ...rec,
      createdAt: serverTimestamp(),
    });
    return { id: recId, ...rec };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${recId}`);
  }
}

export async function fetchInvoices(
  isAdminMode: boolean,
  ownerUid: string,
): Promise<InvoiceRecord[]> {
  const path = 'invoices';
  try {
    const q = isAdminMode
      ? query(collection(db, path), limit(200))
      : query(collection(db, path), where('ownerUid', '==', ownerUid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<InvoiceRecord, 'id'>) }))
      .sort((a, b) => b.issuedDate.localeCompare(a.issuedDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function switchPackageWithProRata(
  customer: CustomerAccount,
  newPackage: IspPackage,
  effectiveDate: Date = new Date(),
): Promise<{ calculation: ProRataCalculation; invoice: InvoiceRecord }> {
  const calc = calculateProRataChange(
    customer.monthlyRate,
    customer.packageName,
    newPackage,
    effectiveDate,
    customer.billingDay,
  );

  const invoiceId = sanitizeId(`pr_${customer.id.slice(0, 10)}_${Date.now()}`);
  const invoiceNumber = `PR-${String(Date.now()).slice(-6)}`;
  const dueDate = new Date(
    effectiveDate.getFullYear(),
    effectiveDate.getMonth(),
    effectiveDate.getDate() + 14,
  );
  const invoiceStatus: InvoiceStatus = calc.netTotal < 0 ? 'credited' : 'issued';

  const invoicePayload = {
    customerId: customer.id,
    ownerUid: customer.ownerUid,
    invoiceNumber,
    invoiceType: 'prorata' as InvoiceType,
    billingPeriod: `${calc.billingCycleStart} to ${calc.billingCycleEnd}`,
    issuedDate: calc.effectiveDate,
    dueDate: toIsoDate(dueDate),
    status: invoiceStatus,
    subtotal: calc.netSubtotal,
    taxAmount: calc.taxAmount,
    totalAmount: calc.netTotal,
    prorataSummary: clampText(calc.summary, 240),
    lineItems: calc.lineItems.map((item) => ({
      description: clampText(item.description, 140),
      amount: item.amount,
    })),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'customers', customer.id), {
      packageId: newPackage.id,
      packageName: newPackage.name,
      downloadMbps: newPackage.downloadMbps,
      uploadMbps: newPackage.uploadMbps,
      dataCapGb: newPackage.dataCapGb,
      monthlyRate: newPackage.monthlyPrice,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'invoices', invoiceId), invoicePayload);
    await batch.commit();

    return {
      calculation: calc,
      invoice: {
        id: invoiceId,
        ...invoicePayload,
        createdAt: undefined,
        updatedAt: undefined,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `customers/${customer.id}`);
  }
}

export async function payCustomerInvoice(invoiceId: string): Promise<void> {
  const path = `invoices/${invoiceId}`;
  try {
    await updateDoc(doc(db, 'invoices', invoiceId), {
      status: 'paid' as InvoiceStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchFaultTickets(
  isAdminMode: boolean,
  ownerUid: string,
): Promise<FaultTicket[]> {
  const path = 'tickets';
  try {
    const q = isAdminMode
      ? query(collection(db, path), limit(200))
      : query(collection(db, path), where('ownerUid', '==', ownerUid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<FaultTicket, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFaultTicket(
  customer: CustomerAccount,
  input: {
    category: TicketCategory;
    priority: TicketPriority;
    subject: string;
    description: string;
    diagnosticNote: string;
  },
): Promise<FaultTicket> {
  const ticketId = sanitizeId(`tkt_${Date.now()}`);
  const ticketNumber = `FLT-${String(Date.now()).slice(-4)}`;
  const path = `tickets/${ticketId}`;

  const payload = {
    customerId: customer.id,
    ownerUid: customer.ownerUid,
    ticketNumber,
    customerName: clampText(customer.fullName, FIELD_LIMITS.fullNameMax),
    category: input.category,
    priority: input.priority,
    status: 'open' as TicketStatus,
    subject: clampText(input.subject, FIELD_LIMITS.subjectMax),
    description: clampText(input.description, FIELD_LIMITS.descriptionMax),
    assignedTo: '',
    resolutionNotes: '',
    diagnosticNote: clampText(input.diagnosticNote, 200),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'tickets', ticketId), payload);
    return {
      id: ticketId,
      ...payload,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOpenCustomerTicket(
  ticketId: string,
  updates: { priority: TicketPriority; description: string },
): Promise<void> {
  const path = `tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'tickets', ticketId), {
      priority: updates.priority,
      description: clampText(updates.description, FIELD_LIMITS.descriptionMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminTransitionTicket(
  ticketId: string,
  updates: {
    status: TicketStatus;
    assignedTo: string;
    resolutionNotes: string;
  },
): Promise<void> {
  const path = `tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'tickets', ticketId), {
      status: updates.status,
      assignedTo: clampText(updates.assignedTo, FIELD_LIMITS.assignedToMax),
      resolutionNotes: clampText(updates.resolutionNotes, FIELD_LIMITS.resolutionNotesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminFetchAllCustomers(): Promise<CustomerAccount[]> {
  const path = 'customers';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CustomerAccount, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateCustomerStatus(
  customerId: string,
  status: CustomerStatus,
): Promise<void> {
  const path = `customers/${customerId}`;
  try {
    await updateDoc(doc(db, 'customers', customerId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminMarkInvoiceStatus(
  invoiceId: string,
  status: InvoiceStatus,
): Promise<void> {
  const path = `invoices/${invoiceId}`;
  try {
    await updateDoc(doc(db, 'invoices', invoiceId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function paginateList<T>(
  items: T[],
  page: number,
  pageSize: number,
): QueryPaginationState<T> {
  const totalMatching = items.length;
  const totalPages = Math.max(1, Math.ceil(totalMatching / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  const sliced = items.slice(start, start + pageSize);

  return {
    items: sliced,
    page: safePage,
    pageSize,
    totalMatching,
    hasPrevPage: safePage > 1,
    hasNextPage: safePage < totalPages,
  };
}

export function sortRecords<T>(
  items: T[],
  getValue: (item: T) => string | number,
  direction: SortDirection,
): T[] {
  return [...items].sort((a, b) => {
    const va = getValue(a);
    const vb = getValue(b);
    let cmp = 0;
    if (typeof va === 'number' && typeof vb === 'number') {
      cmp = va - vb;
    } else {
      cmp = String(va).localeCompare(String(vb));
    }
    return direction === 'asc' ? cmp : -cmp;
  });
}
