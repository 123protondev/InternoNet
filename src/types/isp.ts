import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'customer' | 'admin';

export type PackageTier = 'residential' | 'business';

export type CustomerStatus = 'active' | 'suspended' | 'pending_install';

export type InvoiceType = 'monthly' | 'prorata';

export type InvoiceStatus = 'issued' | 'paid' | 'credited' | 'overdue' | 'void';

export type TicketCategory =
  | 'connection_drop'
  | 'slow_speed'
  | 'hardware'
  | 'billing'
  | 'installation';

export type TicketPriority = 'low' | 'medium' | 'high' | 'critical';

export type TicketStatus = 'open' | 'in_progress' | 'resolved';

// Verbatim constraints synced with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  accountNumberPattern: /^SS-[0-9]{4,8}$/,
  isoDatePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  fullNameMin: 2,
  fullNameMax: 100,
  phoneMin: 5,
  phoneMax: 32,
  addressMin: 5,
  addressMax: 200,
  subjectMin: 3,
  subjectMax: 140,
  descriptionMin: 5,
  descriptionMax: 1200,
  resolutionNotesMax: 800,
  assignedToMax: 80,
} as const;

export interface IspPackage {
  id: string;
  code: string;
  name: string;
  tier: PackageTier;
  downloadMbps: number;
  uploadMbps: number;
  dataCapGb: number; // 0 = unlimited
  monthlyPrice: number;
  slaTarget: string;
  hardwareIncluded: string;
  description: string;
  isActive: boolean;
}

export interface CustomerAccount {
  id: string;
  ownerUid: string;
  accountNumber: string;
  fullName: string;
  email: string;
  phone: string;
  serviceAddress: string;
  packageId: string;
  packageName: string;
  downloadMbps: number;
  uploadMbps: number;
  dataCapGb: number;
  monthlyRate: number;
  status: CustomerStatus;
  ontSerial: string;
  billingDay: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UsageRecord {
  id: string;
  customerId: string;
  ownerUid: string;
  date: string; // YYYY-MM-DD
  downloadGb: number;
  uploadGb: number;
  peakMbps: number;
  avgLatencyMs: number;
  packetLossPct: number;
  createdAt?: Timestamp;
}

export interface InvoiceLineItem {
  description: string;
  amount: number;
}

export interface InvoiceRecord {
  id: string;
  customerId: string;
  ownerUid: string;
  invoiceNumber: string;
  invoiceType: InvoiceType;
  billingPeriod: string;
  issuedDate: string;
  dueDate: string;
  status: InvoiceStatus;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  prorataSummary: string;
  lineItems: InvoiceLineItem[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FaultTicket {
  id: string;
  customerId: string;
  ownerUid: string;
  ticketNumber: string;
  customerName: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  subject: string;
  description: string;
  assignedTo: string;
  resolutionNotes: string;
  diagnosticNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ProRataCalculation {
  effectiveDate: string;
  billingCycleStart: string;
  billingCycleEnd: string;
  cycleDays: number;
  remainingDays: number;
  oldDailyRate: number;
  newDailyRate: number;
  unusedCredit: number; // negative amount
  newPlanCharge: number; // positive amount
  netSubtotal: number;
  taxAmount: number;
  netTotal: number;
  isUpgrade: boolean;
  summary: string;
  lineItems: InvoiceLineItem[];
}

export type SortDirection = 'asc' | 'desc';

export interface QueryPaginationState<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalMatching: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}
