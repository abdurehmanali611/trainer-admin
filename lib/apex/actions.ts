import { apexGet, apexList, apexPatch, apexPost, apexDelete } from "./api";
import { mapApexApiError } from "./api";
import {
  invalidateApexListCache,
  readListCache,
  writeListCache,
} from "./listCache";
import { persistApexSession, type ApexMember } from "./auth";
import { APEX_SUBSCRIPTION_MODULES } from "@/constants/subscriptionModules";

/* ------------------------------------------------------------------ */
/* Vocabulary — Django REST codes → the console's lowercase statuses    */
/* ------------------------------------------------------------------ */

const n = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const str = (value: unknown): string => (value == null ? "" : String(value));

const lower = (value: unknown): string => str(value).trim().toLowerCase();

/** `ACTIVE` → `active`, `DUE_SOON` → `due_soon`. */
const status = (value: unknown): string => lower(value);

const bool = (value: unknown): boolean =>
  value === true || str(value).toLowerCase() === "true" || value === 1 || value === "1";

/**
 * Django's `billing_state`/`subscription_state` pair → the console's renewal
 * standing: active · warning · grace · expired · trial · exempt · setup_pending.
 */
function subscriptionStanding(billingState: unknown, subscriptionState: unknown): string {
  const billing = upper(billingState);
  switch (billing) {
    case "EXEMPT":
      return "exempt";
    case "TRIAL":
    case "TRIAL_ENDING":
      return "trial";
    case "TRIAL_EXPIRED":
    case "EXPIRED":
      return "expired";
    case "ON_HOLD":
    case "GRACE":
      return "grace";
    case "DUE_SOON":
      return "warning";
    case "ACTIVE":
      return "active";
    case "UNPAID":
      return "setup_pending";
    default:
      break;
  }
  const sub = upper(subscriptionState);
  if (sub === "UNPAID") return "setup_pending";
  if (sub === "EXPIRED") return "expired";
  if (sub === "DUE_SOON") return "warning";
  return "active";
}

const upper = (value: unknown): string => str(value).trim().toUpperCase();

/** `APPROVED` → `approved` — the casing every table filter matches on. */
const reviewStatus = (value: unknown): SignupReviewStatus => {
  const raw = lower(value);
  if (raw.startsWith("approv") || raw === "paid") return "approved";
  if (raw.startsWith("reject") || raw === "declined" || raw === "denied") return "rejected";
  return "pending";
};

/* ------------------------------------------------------------------ */
/* Row shapes (identical to the reference console, yearly-only)         */
/* ------------------------------------------------------------------ */

export type DashboardSummary = {
  pendingSetupPayments: number;
  pendingYearlyPayments: number;
  unreadFeedback: number;
  suspendedTenants: number;
  bannedTenants: number;
  setupPendingTenants: number;
  inactiveTenants: number;
  billingHoldTenants: number;
  graceOrExpiredTenants: number;
  trialsEndingSoon: number;
  trialExpiredTenants: number;
  totalTenants: number;
  /** Alias of totalTenants for trainer-facing UI. */
  totalTrainers: number;
  totalUsers: number;
  disabledUsers: number;
  tenantsByBusinessType: { businessType: string; label: string; count: number }[];
};

export type SignupPipelineRow = {
  tinNumber: string;
  hotelDisplayName: string;
  businessType: string | null;
  ownerUserName: string;
  managerUsername: string | null;
  setupFeeETB: number;
  paymentTransactionRef: string | null;
  paymentChannel: string | null;
  registeredAt: string;
  pendingSetupPaymentId: number | null;
  salesAgentId?: number | null;
  salesAgentName?: string | null;
};

export type SignupReviewStatus = "pending" | "approved" | "rejected";

/** Wholesaler signed up in the current calendar month, with setup review status. */
export type MonthlySignupRow = SignupPipelineRow & {
  status: SignupReviewStatus;
  subscriptionStatus: string;
};

export type TenantBillingInput = {
  setupFeeETB?: number;
  yearlyFeeETB?: number;
  billingNotes?: string | null;
  isIllustrationTenant?: boolean;
  billingHold?: boolean;
  billingHoldNote?: string;
  freeTrialEndsAt?: string | null;
};

export type PricingRuleRow = {
  id: number;
  businessType: string;
  modulesKey: string;
  modules: string[];
  setupFeeETB: number;
  yearlyFeeETB: number;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
  /** trainer plans price each module separately. */
  inventoryYearlyFeeETB?: number;
  hrYearlyFeeETB?: number;
  salesRoleYearlyFeeETB?: number;
  isDefault?: boolean;
};

export type PricingRuleInput = {
  id?: number;
  businessType?: string;
  modules?: string[];
  setupFeeETB: number;
  yearlyFeeETB?: number;
  description?: string | null;
  isActive?: boolean;
  sortOrder?: number;
  inventoryYearlyFeeETB?: number;
  hrYearlyFeeETB?: number;
  salesRoleYearlyFeeETB?: number;
};

export type TenantListItem = {
  id: number;
  tinNumber: string;
  hotelDisplayName: string;
  businessType: string | null;
  accountStatus: string;
  subscriptionStatus: string;
  billingState: string;
  setupFeeApproved: boolean;
  setupFeeETB: number;
  yearlyFeeETB: number;
  ownerUserName: string;
  managerUsername: string | null;
  createdAt: string | null;
  billingHold: boolean;
  isIllustrationTenant: boolean;
  unreadFeedback: number;
  logoUrl?: string | null;
  staffCount: number;
  branchCount: number;
  lotCount: number;
  stockValueETB: number;
  parentName?: string | null;
  parentTin?: string | null;
  isBranch: boolean;
  isMain: boolean;
  daysToRenewal?: number | null;
  salesAgentId?: number | null;
  salesAgentName?: string | null;
};

/** Trainer portfolio row from `/api/admin/trainers/`. */
export type TrainerListItem = {
  trainerId: string;
  trainerDisplayName: string;
  businessType: string | null;
  accountStatus: string;
  subscriptionStatus: string;
  setupFeeApproved: boolean;
  setupFeeETB: number;
  yearlyFeeETB: number;
  ownerUserName: string;
  createdAt: string | null;
  billingHold: boolean;
  isIllustrationTrainer: boolean;
  unreadFeedback: number;
  salesAgentId?: number | null;
  salesAgentName?: string | null;
  freeTrialEndsAt?: string | null;
  paidUntil?: string | null;
  id: number;
  tinNumber: string;
  hotelDisplayName: string;
  billingState: string;
  isIllustrationTenant: boolean;
  managerUsername: string | null;
  logoUrl?: string | null;
  staffCount: number;
  branchCount: number;
  lotCount: number;
  stockValueETB: number;
  isBranch: boolean;
  isMain: boolean;
};

export type TrainerBillingInput = {
  setupFeeETB?: number;
  yearlyFeeETB?: number;
  billingNotes?: string | null;
  isIllustrationTrainer?: boolean;
  billingHold?: boolean;
  freeTrialEndsAt?: string | null;
  salesAgentId?: number | null;
};

export type TrainerPaymentRow = {
  id: number;
  paymentKind: string;
  amountETB: number;
  status: string;
  transactionRef: string;
  submittedAt: string;
};

export type TrainerUserMonitoringRow = {
  id: number;
  userName: string;
  displayName?: string;
  role: string;
  trainerId: string;
  trainerDisplayName: string;
  businessType: string;
  loginDisabled: boolean;
  loginDisabledReason: string | null;
  createdAt: string | null;
  phone?: string | null;
  email?: string | null;
  mode?: string | null;
  tinNumber?: string;
  hotelDisplayName?: string;
};

export type TrainerDetail = TrainerListItem & {
  modules: string[];
  logoUrl: string | null;
  suggestedSetupFeeETB: number;
  suggestedYearlyFeeETB: number;
  feesManuallySet: boolean;
  feesMatchCatalog: boolean;
  subscriptionPaymentApproved: boolean;
  subscriptionPaidUntil: string | null;
  paidYearsCount: number;
  billingStartedAt: string | null;
  freeTrialEndsAt: string | null;
  billingNotes: string | null;
  paymentChannel: string | null;
  paymentTransactionRef: string | null;
  suspendedReason: string | null;
  bannedReason: string | null;
  users: {
    id: number;
    UserName: string;
    Role: string;
    loginDisabled: boolean;
    loginDisabledReason: string | null;
    createdAt: string;
  }[];
  recentPayments: TrainerPaymentRow[];
  operationalSnapshot: {
    staffCount: number;
    ordersToday: number;
    openOrders: number;
    pendingPurchaseRequests: number;
    pendingStockOutRequests: number;
    pendingItemRegistrations: number;
    clientCount: number;
    sessionCount: number;
  };
  clientCount: number;
  email: string;
  phone: string;
  fullName: string;
  gymName: string;
  isLoginActive: boolean;
};

export type TrainerOnboardingResult = {
  trainerId: string;
  trainerDisplayName: string;
  ownerUserName: string;
  setupFeeETB: number;
  yearlyFeeETB: number;
  setupFeeApproved: boolean;
};

/** One module switch line — the yearly price comes from the active plan. */
export type TenantModuleLine = {
  code: string;
  name: string;
  alwaysOn: boolean;
  enabled: boolean;
  yearlyFeeETB: number | null;
};

export type TenantUserRow = {
  id: number;
  UserName: string;
  displayName: string;
  Role: string;
  loginDisabled: boolean;
  loginDisabledReason: string | null;
  createdAt: string;
};

export type TenantPaymentRow = {
  id: number;
  paymentKind: string;
  amountETB: number;
  status: string;
  transactionRef: string;
  submittedAt: string;
  years?: number;
};

export type TenantFamilyMember = {
  id: number;
  tinNumber: string;
  name: string;
  isMain: boolean;
  isRoot: boolean;
  logoUrl: string | null;
};

export type TenantDetail = {
  id: number;
  tinNumber: string;
  hotelDisplayName: string;
  businessType: string | null;
  parentName: string | null;
  parentTin: string | null;
  isBranch: boolean;
  isMain: boolean;
  isRoot: boolean;
  family: TenantFamilyMember[];
  logoUrl: string | null;
  accountStatus: string;
  subscriptionStatus: string;
  billingState: string;
  modules: string[];
  moduleLines: TenantModuleLine[];
  setupFeeETB: number;
  yearlyFeeETB: number;
  suggestedSetupFeeETB: number;
  suggestedYearlyFeeETB: number;
  feesManuallySet: boolean;
  feesMatchCatalog: boolean;
  setupFeeApproved: boolean;
  subscriptionPaymentApproved: boolean;
  subscriptionPaidUntil: string | null;
  paidYearsCount: number;
  billingHold: boolean;
  billingHoldNote: string;
  billingStartedAt: string | null;
  isIllustrationTenant: boolean;
  freeTrialEndsAt: string | null;
  trialDaysLeft: number | null;
  daysToRenewal: number | null;
  nextRenewalDate: string | null;
  billingNotes: string | null;
  paymentChannel: string | null;
  paymentTransactionRef: string | null;
  planName: string | null;
  ownerUserName: string;
  phone: string;
  address: string;
  vatRate: number;
  suspendedReason: string | null;
  bannedReason: string | null;
  deletedReason: string | null;
  users: TenantUserRow[];
  recentPayments: TenantPaymentRow[];
  operationalSnapshot: {
    staffCount: number;
    branchCount: number;
    lotCount: number;
    stockValueETB: number;
    paymentsCount: number;
    setupPaymentsCount: number;
    pendingPurchaseRequests?: number;
    pendingStockOutRequests?: number;
    pendingItemRegistrations?: number;
    openOrders?: number;
    ordersToday?: number;
  };
  chat: {
    threadId: number | null;
    status: string | null;
    subject: string;
    unreadFromTenant: number;
    messages: number;
  };
  salesRoleEnabled: boolean;
  salesAgentId?: number | null;
  salesAgentName?: string | null;
};

export type PaymentRow = {
  id: number;
  tenantId: number;
  tinNumber: string;
  paymentKind: string;
  amountETB: number;
  paymentChannel: string;
  transactionRef: string;
  status: string;
  submittedAt: string;
  hotelDisplayName: string | null;
  years?: number;
  salesAgentId?: number | null;
  salesAgentName?: string | null;
};

export type TenantUserMonitoringRow = {
  id: number;
  userName: string;
  displayName: string;
  role: string;
  tinNumber: string;
  hotelDisplayName: string;
  businessType: string;
  loginDisabled: boolean;
  loginDisabledReason: string | null;
  createdAt: string | null;
};

export type AuditLogRow = {
  id: number;
  action: string;
  targetTinNumber: string | null;
  targetUserId: number | null;
  reason: string | null;
  apexMemberName: string | null;
  createdAt: string;
  category?: string;
  detail?: string;
};


export type FeedbackThreadRow = {
  id: number;
  tenantId: number;
  tinNumber: string;
  hotelDisplayName: string;
  status: string;
  unreadFromTenant: number;
  updatedAt: string;
  lastMessage?: { body: string; senderSide: string; createdAt: string } | null;
};

export type FeedbackDirectoryRow = {
  tenantId: number;
  tinNumber: string;
  hotelDisplayName: string;
  trainerId: string;
  trainerDisplayName: string;
  logoUrl?: string | null;
  threadId: number | null;
  chatStatus: string;
  unreadFromTenant: number;
  unreadFromTrainer: number;
  updatedAt: string | null;
  lastMessage?: { body: string; senderSide: string; createdAt: string } | null;
};

export type FeedbackThreadDetail = {
  id: number;
  tenantId: number;
  tinNumber: string;
  hotelDisplayName: string;
  status: string;
  messages: {
    id: number;
    senderSide: string;
    tenantUserName: string | null;
    apexDisplayName: string | null;
    body: string;
    imageUrl: string | null;
    createdAt: string;
  }[];
};

export type SignupPricingPreview = {
  setupFeeETB: number;
  yearlyFeeETB: number;
  source: string;
};

export type TenantOnboardingResult = {
  id: number;
  tinNumber: string;
  hotelDisplayName: string;
  ownerUserName: string;
  ownerRole: string;
  setupFeeETB: number;
  setupFeeApproved: boolean;
  userId: number;
};

export type TenantWithoutOwnerRow = {
  id: number;
  tinNumber: string;
  hotelDisplayName: string;
  businessType: string | null;
  hasStaffUsers: boolean;
};

export type OwnerAccountRow = {
  id: number;
  userName: string;
  displayName: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  propertyCount: number;
  createdAt: string;
};

export type ApexCreateTenantInput = {
  businessName: string;
  userName: string;
  password: string;
  businessType: string;
  modules: string[];
  logoUrl?: string | null;
  tinNumber?: string | null;
  paymentChannel?: string | null;
  paymentTransactionRef?: string | null;
  confirmPaymentReceived?: boolean;
  isIllustrationTenant?: boolean;
  billingNotes?: string | null;
  salesAgentId?: number | null;
};

export type SalesAgentRow = {
  id: number;
  displayName: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  tenantCount: number;
  trainerCount: number;
};

export type ApexCreateTenantOwnerInput = {
  tinNumber: string;
  userName: string;
  password: string;
  logoUrl?: string | null;
  paymentChannel?: string | null;
  paymentTransactionRef?: string | null;
  confirmPaymentReceived?: boolean;
};

export type ApexCreateOwnerAccountInput = {
  userName: string;
  password: string;
  displayName?: string | null;
  phone?: string | null;
  email?: string | null;
  linkTinNumber?: string | null;
};

/* ------------------------------------------------------------------ */
/* Cache plumbing                                                       */
/* ------------------------------------------------------------------ */

const listInflight = new Map<string, Promise<unknown>>();

export function dedupeApexRead<T>(key: string, run: () => Promise<T>): Promise<T> {
  const cached = readListCache<T>(key);
  if (cached != null) return Promise.resolve(cached);

  const existing = listInflight.get(key);
  if (existing) return existing as Promise<T>;

  const p = (async () => {
    try {
      const result = await run();
      writeListCache(key, result);
      return result;
    } finally {
      listInflight.delete(key);
    }
  })();
  listInflight.set(key, p);
  return p;
}

export function invalidateApexCaches(prefix?: string): void {
  invalidateApexListCache(prefix);
}

function invalidateTenantDetailCaches() {
  invalidateApexCaches("apex:tenant:");
  invalidateApexCaches("apex:tenant-payments:");
}

function afterPaymentMutation() {
  invalidateApexCaches("apex:summary");
  invalidateApexCaches("apex:payments");
  invalidateApexCaches("apex:tenants");
  invalidateApexCaches("apex:signups");
  invalidateTenantDetailCaches();
}

function afterTenantAccountMutation() {
  invalidateApexCaches("apex:summary");
  invalidateApexCaches("apex:tenants");
  invalidateApexCaches("apex:signups");
  invalidateTenantDetailCaches();
}

function afterUserMutation() {
  invalidateApexCaches("apex:summary");
  invalidateApexCaches("apex:users");
  invalidateTenantDetailCaches();
}

function afterBillingMutation() {
  invalidateApexCaches("apex:summary");
  invalidateApexCaches("apex:tenants");
  invalidateApexCaches("apex:payments");
  invalidateTenantDetailCaches();
}

function afterModuleMutation() {
  invalidateApexCaches("apex:summary");
  invalidateApexCaches("apex:tenants");
  invalidateTenantDetailCaches();
}

function afterPricingMutation() {
  invalidateApexCaches("apex:pricing");
  invalidateApexCaches("apex:tenants");
  invalidateTenantDetailCaches();
}

function afterOnboardingMutation() {
  invalidateApexCaches();
}

/* ------------------------------------------------------------------ */
/* Trainer id resolution (legacy name: resolveTenantId)                 */
/* Apex routes use numeric trainer pk — no TIN /api/tenants index.      */
/* ------------------------------------------------------------------ */

type TenantRef = { id: number; tinNumber: string; hotelDisplayName: string; businessType: string };

async function tenantIndex(): Promise<TenantRef[]> {
  const trainers = await fetchTrainers();
  return trainers.map((t) => ({
    id: t.id,
    tinNumber: t.trainerId,
    hotelDisplayName: t.trainerDisplayName,
    businessType: t.businessType || "gym",
  }));
}

/** Trainer id (string/number) → numeric pk for admin_api routes. */
export async function resolveTenantId(ref: string | number): Promise<number> {
  if (typeof ref === "number") {
    if (!Number.isFinite(ref) || ref <= 0) throw new Error(`Invalid trainer id ${ref}.`);
    return ref;
  }
  const wanted = String(ref).trim();
  if (!wanted) throw new Error("No trainer identifier provided.");
  const asNum = Number(wanted);
  if (Number.isFinite(asNum) && asNum > 0 && String(asNum) === wanted) return asNum;
  const index = await tenantIndex();
  const cached = index.find((row) => row.tinNumber === wanted || String(row.id) === wanted);
  if (cached) return cached.id;
  throw new Error(`No trainer with id ${ref}.`);
}

async function tinOfTenant(id: number | string): Promise<string | null> {
  return String(id);
}

/* ------------------------------------------------------------------ */
/* Login                                                              */
/* ------------------------------------------------------------------ */

export function mapApexLoginError(error: unknown): string {
  const mapped = mapApexApiError(error, "");
  const raw = (mapped || (error instanceof Error ? error.message : String(error ?? ""))).trim();
  const m = raw.toLowerCase();
  if (m.includes("invalid username or password") || m.includes("account is not active")) {
    return "Invalid username or password.";
  }
  return raw || "Login failed";
}

type LoginBody = {
  access: string;
  refresh: string;
  user?: { id: number; username: string; name: string | null; role: string };
  member?: {
    id: number;
    UserName: string;
    displayName: string | null;
    role: string;
  };
};

export async function apexLoginAction(
  UserName: string,
  Password: string,
): Promise<{ token: string; member: ApexMember }> {
  // Prefer the shared-DB trainer admin_api (Feature 16/17 queues). Fall back
  // to the legacy APEX user login if that path is unavailable.
  try {
    const body = await apexPost<LoginBody>("/api/admin/auth/login/", {
      username: UserName.trim(),
      password: Password,
    });
    const member: ApexMember = body.member ?? {
      id: body.user?.id ?? 0,
      UserName: body.user?.username ?? UserName.trim(),
      displayName: body.user?.name ?? null,
      role: body.user?.role ?? "Admin",
    };
    persistApexSession(body.access, member);
    return { token: body.access, member };
  } catch {
    const body = await apexPost<LoginBody>("/api/auth/login", {
      username: UserName.trim(),
      password: Password,
    });
    const member: ApexMember = {
      id: body.user?.id ?? 0,
      UserName: body.user?.username ?? UserName.trim(),
      displayName: body.user?.name ?? null,
      role: body.user?.role ?? "APEX",
    };
    persistApexSession(body.access, member);
    return { token: body.access, member };
  }
}

/* ------------------------------------------------------------------ */
/* Row mappers                                                        */
/* ------------------------------------------------------------------ */

type Json = Record<string, unknown>;

function axisOf(row: Json): string {
  return bool(row.is_branch) || row.parent != null ? "Branch" : "Company";
}

/** Backend lines and legacy payloads use aliases ("Sales role", "HR"); the
 * console keys checkboxes, plans and pricing by canonical display names. */
function canonicalModuleName(name: unknown): string | null {
  const value = String(name ?? "").trim().toLowerCase();
  if (value === "inventory") return "Inventory";
  if (value === "hr" || value === "hr module") return "HR Module";
  if (value === "sales" || value === "sales role") return "Sales Role";
  return null;
}

function moduleCodesEnabled(row: Json): string[] {
  const lines = Array.isArray(row.modules) ? (row.modules as Json[]) : [];
  const names = lines
    .filter((line) => bool(line.enabled))
    .map((line) => canonicalModuleName(str(line.name)))
    .filter((name): name is string => Boolean(name));
  if (names.length) return names;
  const out: string[] = [];
  if (bool(row.module_inventory)) out.push("Inventory");
  if (bool(row.module_hr)) out.push("HR Module");
  if (bool(row.sales_role_enabled)) out.push("Sales Role");
  return out;
}

function mapTenantListItem(row: Json): TenantListItem {
  return {
    id: n(row.id),
    tinNumber: str(row.tin),
    hotelDisplayName: str(row.name),
    businessType: axisOf(row),
    accountStatus: status(row.account_status),
    subscriptionStatus: subscriptionStanding(row.billing_state, row.subscription_state),
    billingState: lower(row.billing_state),
    setupFeeApproved: bool(row.setup_approved),
    setupFeeETB: n(row.setup_fee),
    yearlyFeeETB: n(row.annual_fee),
    ownerUserName: str(row.owner_username),
    managerUsername: row.manager_username ? str(row.manager_username) : null,
    createdAt: row.created_at ? String(row.created_at) : null,
    billingHold: bool(row.billing_hold),
    isIllustrationTenant: bool(row.is_illustration),
    unreadFeedback: n(row.unread_chat),
    logoUrl: str(row.logo_url) || null,
    staffCount: n(row.staff_count),
    branchCount: n(row.branch_count),
    lotCount: n(row.lot_count),
    stockValueETB: n(row.stock_value),
    parentName: row.parent_name ? str(row.parent_name) : null,
    parentTin: row.parent_tin ? str(row.parent_tin) : null,
    isBranch: bool(row.is_branch),
    isMain: bool(row.is_main),
    daysToRenewal: row.days_to_renewal == null ? null : n(row.days_to_renewal),
    salesAgentId: row.sales_agent == null ? null : n(row.sales_agent),
    salesAgentName: row.sales_agent_name ? str(row.sales_agent_name) : null,
  };
}

function mapModuleLines(row: Json): TenantModuleLine[] {
  const lines = Array.isArray(row.modules) ? (row.modules as Json[]) : [];
  return lines.map((line) => ({
    code: str(line.code),
    name: str(line.name),
    alwaysOn: bool(line.always_on),
    enabled: bool(line.enabled),
    yearlyFeeETB: line.yearly_fee == null ? null : n(line.yearly_fee),
  }));
}

/** Sales agents sign in with the tenant's shared login, so their account row
 *  carries a generated `agent-<timestamp>` username that must never be shown. */
export function isInternalLogin(value: string) {
  return /^agent-[\w.~-]+$/i.test(String(value || "").trim());
}

export function staffDisplayName(
  name: string | null | undefined,
  username: string,
  role?: string,
) {
  const pretty = String(name || "").trim();
  if (pretty && !isInternalLogin(pretty)) return pretty;
  if (isInternalLogin(username)) {
    return String(role || "").toUpperCase() === "SALES"
      ? "Sales agent"
      : "Generated login";
  }
  return username;
}

function mapStaffRow(row: Json): TenantUserRow {
  return {
    id: n(row.id),
    UserName: str(row.username),
    displayName: staffDisplayName(str(row.name), str(row.username), str(row.role)),
    Role: str(row.role),
    loginDisabled: bool(row.login_disabled),
    loginDisabledReason: row.login_disabled_reason ? str(row.login_disabled_reason) : null,
    createdAt: str(row.created_at ?? row.last_login ?? ""),
  };
}

function mapSubscriptionRow(row: Json): TenantPaymentRow & { tenantId: number; tinNumber: string } {
  return {
    id: n(row.id),
    tenantId: n(row.tenant_id ?? row.tenant),
    tinNumber: str(row.tin),
    paymentKind: "yearly",
    amountETB: n(row.amount),
    status: reviewStatus(row.status),
    transactionRef: str(row.transaction_ref || row.transaction_id),
    submittedAt: str(row.submitted_at ?? row.paid_on ?? row.created_at ?? ""),
    years: n(row.years),
  };
}

function mapSetupRow(row: Json): TenantPaymentRow & { tenantId: number; tinNumber: string } {
  return {
    id: n(row.id),
    tenantId: n(row.tenant_id ?? row.tenant),
    tinNumber: str(row.tin),
    paymentKind: "setup",
    amountETB: n(row.amount),
    status: reviewStatus(row.status),
    transactionRef: str(row.transaction_ref),
    submittedAt: str(row.submitted_at ?? row.created_at ?? ""),
  };
}

function mapTenantDetail(
  row: Json,
  staff: Json[],
  payments: TenantPaymentRow[],
): TenantDetail {
  const counts = (row.counts ?? {}) as Json;
  const chat = (row.chat ?? {}) as Json;
  const lines = mapModuleLines(row);
  const suggested = n(row.suggested_annual_fee);
  const current = n(row.annual_fee);
  return {
    id: n(row.id),
    tinNumber: str(row.tin),
    hotelDisplayName: str(row.name),
    businessType: axisOf(row),
    parentName: row.parent_name ? str(row.parent_name) : null,
    parentTin: row.parent_tin ? str(row.parent_tin) : null,
    isBranch: bool(row.is_branch),
    isMain: bool(row.is_main),
    isRoot: bool(row.is_root ?? !row.is_branch),
    family: (Array.isArray(row.family) ? (row.family as Json[]) : []).map((member) => ({
      id: n(member.id),
      tinNumber: str(member.tin),
      name: str(member.name),
      isMain: bool(member.is_main),
      isRoot: bool(member.is_root),
      logoUrl: member.logo_url ? str(member.logo_url) : null,
    })),
    logoUrl: row.logo_url ? str(row.logo_url) : null,
    accountStatus: status(row.account_status),
    subscriptionStatus: subscriptionStanding(row.billing_state, row.subscription_state),
    billingState: lower(row.billing_state),
    modules: moduleCodesEnabled(row),
    moduleLines: lines,
    setupFeeETB: n(row.setup_fee),
    yearlyFeeETB: current,
    suggestedSetupFeeETB: n(row.suggested_setup_fee),
    suggestedYearlyFeeETB: suggested,
    feesManuallySet: bool(row.fees_manually_set),
    feesMatchCatalog:
      (!bool(row.fees_manually_set) || current === suggested) &&
      n(row.setup_fee) === n(row.suggested_setup_fee),
    setupFeeApproved: bool(row.setup_approved),
    subscriptionPaymentApproved: upper(row.subscription_state) !== "UNPAID",
    subscriptionPaidUntil: row.subscription_expires_on ? str(row.subscription_expires_on) : null,
    paidYearsCount: n(row.paid_years ?? counts.payments),
    billingHold: bool(row.billing_hold),
    billingHoldNote: str(row.billing_hold_note),
    billingStartedAt: row.subscription_paid_on ? str(row.subscription_paid_on) : null,
    isIllustrationTenant: bool(row.is_illustration),
    freeTrialEndsAt: row.free_trial_ends_on ? str(row.free_trial_ends_on) : null,
    trialDaysLeft: row.trial_days_left == null ? null : n(row.trial_days_left),
    daysToRenewal: row.days_to_renewal == null ? null : n(row.days_to_renewal),
    nextRenewalDate: row.next_renewal_date ? str(row.next_renewal_date) : null,
    billingNotes: row.subscription_note ? str(row.subscription_note) : null,
    paymentChannel: null,
    paymentTransactionRef: str(row.subscription_transaction_id) || null,
    planName: row.plan ? str(row.plan) : null,
    ownerUserName: str(row.owner_username ?? ((row.owner ?? {}) as Json).username ?? ""),
    phone: str(row.phone),
    address: str(row.address),
    vatRate: n(row.vat_rate),
    suspendedReason: str(row.suspended_reason) || null,
    bannedReason: str(row.banned_reason) || null,
    deletedReason: str(row.deleted_reason) || null,
    users: staff.map(mapStaffRow),
    recentPayments: payments,
    operationalSnapshot: {
      staffCount: n(counts.staff),
      branchCount: n(counts.branches),
      lotCount: n(counts.lots),
      stockValueETB: n(row.stock_value),
      paymentsCount: n(counts.payments),
      setupPaymentsCount: n(counts.setup_payments),
    },
    chat: {
      threadId: chat.thread == null ? null : n(chat.thread),
      status: chat.status ? status(chat.status) : null,
      subject: str(chat.subject),
      unreadFromTenant: n(chat.unread_for_apex),
      messages: n(chat.messages),
    },
    salesRoleEnabled: bool(row.sales_role_enabled),
    salesAgentId: row.sales_agent == null ? null : n(row.sales_agent),
    salesAgentName: row.sales_agent_name ? str(row.sales_agent_name) : null,
  };
}

function mapPaymentRow(row: Json, kind: string): PaymentRow {
  const base = kind === "setup" ? mapSetupRow(row) : mapSubscriptionRow(row);
  return {
    id: base.id,
    tenantId: base.tenantId,
    tinNumber: base.tinNumber,
    paymentKind: kind,
    amountETB: base.amountETB,
    paymentChannel: str(row.channel),
    transactionRef: base.transactionRef,
    status: base.status,
    submittedAt: base.submittedAt,
    hotelDisplayName: str(row.tenant ?? row.hotelDisplayName ?? row.name) || null,
    years: base.years,
    salesAgentName: row.sales_agent_name ? str(row.sales_agent_name) : null,
  };
}

function mapSignupRow(row: Json): SignupPipelineRow & { status: SignupReviewStatus; id: number } {
  return {
    id: n(row.id),
    tinNumber: str(row.tin),
    hotelDisplayName: str(row.name),
    businessType: bool(row.is_branch) ? "Branch" : "Company",
    ownerUserName: str(row.owner_username),
    managerUsername: row.manager_username ? str(row.manager_username) : null,
    setupFeeETB: n(row.setup_amount),
    paymentTransactionRef: str(row.setup_ref) || null,
    paymentChannel: str(row.setup_channel) || null,
    registeredAt: str(row.created_at),
    pendingSetupPaymentId:
      reviewStatus(row.setup_status) === "pending" && row.setup_payment_id != null
        ? n(row.setup_payment_id)
        : null,
    status: reviewStatus(row.setup_status),
    salesAgentName: str(row.sales_agent) || null,
  };
}

function mapThreadRow(row: Json): FeedbackThreadRow {
  return {
    id: n(row.id),
    tenantId: n(row.tenant),
    tinNumber: str(row.tin),
    hotelDisplayName: str(row.tenant_name),
    status: status(row.status),
    unreadFromTenant: n(row.unread_for_apex),
    updatedAt: str(row.updated_at),
    lastMessage: row.last_message
      ? {
          body: str((row.last_message as Json).body),
          senderSide: lower((row.last_message as Json).side),
          createdAt: str((row.last_message as Json).created_at),
        }
      : null,
  };
}

function mapAuditRow(row: Json): AuditLogRow {
  const targetType = lower(row.target_type);
  const targetId = n(row.target_id);
  return {
    id: n(row.id),
    action: str(row.action),
    targetTinNumber: targetType === "tenant" && targetId ? String(targetId) : null,
    targetUserId: targetType === "user" || targetType === "profile" ? targetId : null,
    reason: str(row.reason) || null,
    apexMemberName: str(row.actor) || null,
    createdAt: str(row.at),
    category: str(row.category),
    detail: str(row.detail),
  };
}

function mapSalesAgent(row: Json): SalesAgentRow {
  const count = n(row.trainerCount ?? row.trainer_count ?? row.tenant_count ?? row.tenantCount);
  return {
    id: n(row.id),
    displayName: str(row.name ?? row.displayName),
    phone: str(row.phone) || null,
    email: str(row.email) || null,
    city: str(row.city) || null,
    notes: str(row.notes) || null,
    isActive:
      row.isActive === undefined && row.active === undefined
        ? true
        : bool(row.isActive ?? row.active),
    createdAt: str(row.createdAt ?? row.created_at),
    tenantCount: count,
    trainerCount: count,
  };
}

/** Sales pricing needs stock, so a Sales plan always carries Inventory. */
export function normalizePlanModules(modules: readonly string[]): string[] {
  const set = new Set(modules.map((m) => String(m).trim()).filter(Boolean));
  if (set.has("Sales Role")) set.add("Inventory");
  return APEX_SUBSCRIPTION_MODULES.filter((m) => set.has(m));
}

/** The catalog keys plans by module set, so the plan name is derived, never typed. */
export function planNameFromModules(modules: readonly string[]): string {
  const set = normalizePlanModules(modules);
  if (set.length === 0) return "Base package";
  if (set.length === 1) return set[0];
  const key = set.join(" + ");
  if (key === "Inventory + HR Module") return "Standard plan";
  if (key === "Inventory + Sales Role") return "Basic plan";
  if (key === "Inventory + HR Module + Sales Role") return "Complete plan";
  return key;
}

export function modulesFromPlanName(name: string): string[] | null {
  const value = String(name || "").trim();
  if (!value) return null;
  if (value === "Base package") return [];
  if (value === "Standard plan") return ["Inventory", "HR Module"];
  if (value === "Basic plan") return ["Inventory", "Sales Role"];
  if (value === "Complete plan") return ["Inventory", "HR Module", "Sales Role"];
  const known = value
    .split("+")
    .map((part) => part.trim())
    .filter((part) => (APEX_SUBSCRIPTION_MODULES as readonly string[]).includes(part));
  return known.length > 0 ? known : null;
}

/** Mirrors BackEnd/tenants/pricing.py suggest_fees for a draft module mix. */
export function suggestFeesForModules(
  rules: PricingRuleRow[],
  modules: readonly string[],
): {
  planName: string;
  setupFeeETB: number;
  yearlyFeeETB: number;
  exact: boolean;
} | null {
  const wanted = new Set(
    modules
      .map((m) => canonicalModuleName(m))
      .filter((name): name is string => Boolean(name)),
  );
  const active = rules.filter((r) => r.isActive);
  const exact = active.find((r) => {
    const plan = new Set(r.modules);
    return plan.size === wanted.size && [...wanted].every((m) => plan.has(m));
  });
  if (exact) {
    return {
      planName: exact.modulesKey,
      setupFeeETB: exact.setupFeeETB,
      yearlyFeeETB: exact.yearlyFeeETB,
      exact: true,
    };
  }
  const base = active.find((r) => r.isDefault) ?? active[0];
  if (!base) return null;
  let yearly = base.yearlyFeeETB;
  if (wanted.has("Inventory")) yearly += base.inventoryYearlyFeeETB ?? 0;
  if (wanted.has("HR Module")) yearly += base.hrYearlyFeeETB ?? 0;
  if (wanted.has("Sales Role")) yearly += base.salesRoleYearlyFeeETB ?? 0;
  return {
    planName: base.modulesKey,
    setupFeeETB: base.setupFeeETB,
    yearlyFeeETB: yearly,
    exact: false,
  };
}

function mapPricingRule(row: Json): PricingRuleRow {
  const yearlyFee = n(
    row.yearlyFeeETB ?? row.yearly_fee_etb ?? row.yearly_base_fee,
  );
  const feeModules: string[] = [];
  if (n(row.inventory_yearly_fee) > 0) feeModules.push("Inventory");
  if (n(row.hr_yearly_fee) > 0) feeModules.push("HR Module");
  if (n(row.sales_role_yearly_fee) > 0) feeModules.push("Sales Role");
  const modules = modulesFromPlanName(str(row.name ?? row.modulesKey)) ?? feeModules;
  return {
    id: n(row.id),
    businessType: str(row.businessType) || "gym",
    modulesKey: str(row.modulesKey ?? row.name) || "trainer",
    modules: Array.isArray(row.modules) ? (row.modules as string[]) : modules,
    setupFeeETB: n(row.setupFeeETB ?? row.setup_fee),
    yearlyFeeETB: yearlyFee,
    description: str(row.description) || null,
    isActive: row.isActive === undefined ? bool(row.active) : bool(row.isActive),
    sortOrder: bool(row.is_default ?? row.isDefault) ? 0 : 1,
    updatedAt: str(row.updatedAt ?? row.updated_at ?? row.created_at ?? row.createdAt),
    inventoryYearlyFeeETB: n(row.inventory_yearly_fee),
    hrYearlyFeeETB: n(row.hr_yearly_fee),
    salesRoleYearlyFeeETB: n(row.sales_role_yearly_fee),
    isDefault: bool(row.is_default ?? row.isDefault),
  };
}

/* ------------------------------------------------------------------ */
/* Dashboard + tenant reads                                           */
/* ------------------------------------------------------------------ */

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  return dedupeApexRead("apex:summary", async () => {
    // Prefer the shared-DB admin_api summary (Feature 16 yearly).
    try {
      const row = await apexGet<Json>("/api/admin/dashboard/summary/");
      return {
        pendingSetupPayments: n(row.pendingSetupPayments),
        pendingYearlyPayments: n(row.pendingYearlyPayments),
        unreadFeedback: n(row.unreadFeedback),
        suspendedTenants: n(row.suspendedTrainers),
        bannedTenants: n(row.bannedTrainers),
        setupPendingTenants: n(row.setupPendingTrainers),
        inactiveTenants: n(row.inactiveTrainers),
        billingHoldTenants: n(row.billingHoldTrainers),
        graceOrExpiredTenants: n(row.graceOrExpiredTrainers),
        trialsEndingSoon: n(row.trialsEndingSoon),
        trialExpiredTenants: n(row.trialExpiredTrainers),
        totalTenants: n(row.totalTrainers),
        totalTrainers: n(row.totalTrainers),
        totalUsers: n(row.totalUsers),
        disabledUsers: n(row.disabledUsers),
        tenantsByBusinessType: Array.isArray(row.trainersByBusinessType)
          ? (row.trainersByBusinessType as { businessType: string; label: string; count: number }[])
          : [],
      };
    } catch {
      /* admin_api is required — empty summary rather than legacy tenants routes */
    }
    return {
      pendingSetupPayments: 0,
      pendingYearlyPayments: 0,
      unreadFeedback: 0,
      suspendedTenants: 0,
      bannedTenants: 0,
      setupPendingTenants: 0,
      inactiveTenants: 0,
      billingHoldTenants: 0,
      graceOrExpiredTenants: 0,
      trialsEndingSoon: 0,
      trialExpiredTenants: 0,
      totalTenants: 0,
      totalTrainers: 0,
      totalUsers: 0,
      disabledUsers: 0,
      tenantsByBusinessType: [],
    };
  });
}

export async function fetchTenants(search?: string, businessType?: string): Promise<TenantListItem[]> {
  const trainers = await fetchTrainers(search, businessType);
  return trainers;
}

export async function fetchTenantDetail(tinNumber: string): Promise<TenantDetail> {
  const key = `apex:tenant:${tinNumber}`;
  return dedupeApexRead(key, async () => {
    const id = await resolveTenantId(tinNumber);
    const [row, staff, payments] = await Promise.all([
      apexGet<Json>(`/api/tenants/${id}`),
      apexGet<Json[]>(`/api/tenants/${id}/staff`).catch(() => [] as Json[]),
      fetchTenantPaymentHistory(id),
    ]);
    return mapTenantDetail(row, Array.isArray(staff) ? staff : [], payments);
  });
}

function mapAdminPaymentRow(row: Json): PaymentRow {
  const kind = lower(row.paymentKind ?? row.kind) || "setup";
  const trainerId = str(row.trainerId ?? row.tinNumber ?? row.trainer_id);
  return {
    id: n(row.id),
    tenantId: n(row.trainerId ?? row.tinNumber ?? row.trainer_id ?? row.id),
    tinNumber: trainerId,
    paymentKind: kind,
    amountETB: n(row.amountETB ?? row.amount_etb ?? row.amount),
    paymentChannel: str(row.paymentChannel ?? row.channel),
    transactionRef: str(row.transactionRef ?? row.transaction_ref),
    status: reviewStatus(row.status),
    submittedAt: str(row.submittedAt ?? row.submitted_at),
    hotelDisplayName: str(row.trainerDisplayName ?? row.hotelDisplayName) || null,
    years: undefined,
    salesAgentId: row.salesAgentId == null ? null : n(row.salesAgentId),
    salesAgentName: row.salesAgentName ? str(row.salesAgentName) : null,
  };
}

export async function fetchPendingPayments(kind?: string): Promise<PaymentRow[]> {
  const key = `apex:payments:${kind || "all"}`;
  return dedupeApexRead(key, async () => {
    const wanted = lower(kind || "all");
    const kindParam = wanted === "all" ? undefined : wanted;
    try {
      const page = await apexList<Json>("/api/admin/payments/pending/", {
        ...(kindParam ? { kind: kindParam } : {}),
      });
      return page.rows
        .map(mapAdminPaymentRow)
        .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
    } catch {
      return [] as PaymentRow[];
    }
  });
}

/** Everything already decided for one wholesaler, newest first. */
export async function fetchTenantPaymentHistory(
  tenant: string | number,
  limit = 50,
): Promise<TenantPaymentRow[]> {
  const key = `apex:tenant-payments:${tenant}:${limit}`;
  return dedupeApexRead(key, async () => {
    const id = await resolveTenantId(tenant);
    const [subscriptions, setups] = await Promise.all([
      apexGet<Json[]>(`/api/tenants/${id}/payments`).catch(() => [] as Json[]),
      apexList<Json>("/api/tenants/setup-payments", { tenant: id, limit: 200 })
        .then((page) => page.rows)
        .catch(() => [] as Json[]),
    ]);
    const rows = [
      ...(Array.isArray(subscriptions) ? subscriptions : []).map((row) =>
        mapSubscriptionRow(row),
      ),
      ...setups.map((row) => mapSetupRow(row)),
    ];
    return rows
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
      .slice(0, limit);
  });
}

/* ------------------------------------------------------------------ */
/* Payment decisions                                                  */
/* ------------------------------------------------------------------ */

/** Resolve a pending setup/yearly row by trainer id (tinNumber). */
async function pendingSubmissionId(
  kind: "setup" | "yearly",
  tinNumber: string,
): Promise<number> {
  const rows = await fetchPendingPayments(kind);
  const wanted = String(tinNumber).trim().toLowerCase();
  const match =
    rows.find((row) => row.tinNumber.toLowerCase() === wanted) ??
    rows.find((row) => String(row.tenantId) === wanted);
  if (!match) throw new Error(`No pending ${kind} payment for ${tinNumber}.`);
  return match.id;
}

export async function approveSetup(tinNumber: string) {
  const id = await pendingSubmissionId("setup", tinNumber);
  await apexPost(`/api/admin/payments/${id}/approve/`);
  afterPaymentMutation();
}

export async function rejectSetup(tinNumber: string, reason: string) {
  const id = await pendingSubmissionId("setup", tinNumber);
  await apexPost(`/api/admin/payments/${id}/reject/`, { reason: reason.trim() });
  afterPaymentMutation();
}

/** Approve a trainer's yearly apex subscription payment. */
export async function approveYearly(tinNumber: string) {
  const id = await pendingSubmissionId("yearly", tinNumber);
  await apexPost(`/api/admin/payments/${id}/approve/`);
  afterPaymentMutation();
}

/** Approve a pending payment by submission id. */
export async function approvePayment(submissionId: number) {
  await apexPost(`/api/admin/payments/${submissionId}/approve/`);
  afterPaymentMutation();
}

export async function rejectSetupPayment(submissionId: number, reason: string) {
  const note = reason.trim();
  if (note.length < 4) throw new Error("Explain the rejection — the trainer sees it.");
  await apexPost(`/api/admin/payments/${submissionId}/reject/`, { reason: note });
  afterPaymentMutation();
}

export async function rejectPayment(submissionId: number, reason: string) {
  const note = reason.trim();
  if (!note) throw new Error("Rejection reason is required");
  await apexPost(`/api/admin/payments/${submissionId}/reject/`, { reason: note });
  afterPaymentMutation();
}

export async function releaseHold(tinNumber: string) {
  await releaseTrainerHold(String(tinNumber));
}

/* ------------------------------------------------------------------ */
/* Access control                                                     */
/* ------------------------------------------------------------------ */

async function runAccessAction(
  tinNumber: string,
  action: "suspend" | "unsuspend" | "ban" | "unban" | "delete" | "restore",
  reason?: string,
) {
  await trainerAccessAction(String(tinNumber), action, reason);
  afterTenantAccountMutation();
}

export const suspendTenant = (tinNumber: string, reason: string) =>
  runAccessAction(tinNumber, "suspend", reason);
export const unsuspendTenant = (tinNumber: string) => runAccessAction(tinNumber, "unsuspend");
export const banTenant = (tinNumber: string, reason: string) =>
  runAccessAction(tinNumber, "ban", reason);
export const unbanTenant = (tinNumber: string) => runAccessAction(tinNumber, "unban");
export const deleteTenant = (tinNumber: string, reason: string) =>
  runAccessAction(tinNumber, "delete", reason);
export const restoreDeletedTenant = (tinNumber: string, reason?: string) =>
  runAccessAction(tinNumber, "restore", reason);

export async function setUserLoginDisabled(userId: number, disabled: boolean, _reason?: string) {
  await apexPatch(`/api/admin/clients/${userId}/access/`, { disabled });
  afterUserMutation();
}

/* ------------------------------------------------------------------ */
/* Chat — one thread per wholesaler, addressed by tenant id            */
/* ------------------------------------------------------------------ */

export async function fetchFeedbackThreads(limit = 500): Promise<FeedbackThreadRow[]> {
  const key = `apex:feedback:${limit}`;
  return dedupeApexRead(key, async () => {
    const page = await apexList<Json>("/api/admin/chat/threads/", { limit });
    return page.rows.map((row) => {
      const trainerId = n(row.trainerId ?? row.id);
      return {
        id: trainerId,
        tenantId: trainerId,
        tinNumber: str(row.trainerId ?? row.id),
        hotelDisplayName: str(row.trainerDisplayName),
        status: status(row.status) || "open",
        unreadFromTenant: n(row.unreadFromTrainer ?? row.unreadFromTenant),
        updatedAt: str(row.updatedAt),
        lastMessage: row.lastMessage
          ? {
              body: str((row.lastMessage as Json).body),
              senderSide: str((row.lastMessage as Json).senderSide),
              createdAt: str((row.lastMessage as Json).createdAt),
            }
          : null,
      };
    });
  });
}

export async function fetchFeedbackDirectory(search?: string): Promise<FeedbackDirectoryRow[]> {
  const key = `apex:feedback-dir:${(search || "").trim().toLowerCase()}`;
  return dedupeApexRead(key, async () => {
    const page = await apexList<Json>("/api/admin/chat/directory/", {
      search: (search || "").trim() || undefined,
    });
    return page.rows.map((row) => {
      const trainerId = str(row.trainerId);
      const name = str(row.trainerDisplayName);
      const unread = n(row.unreadFromTrainer ?? row.unreadFromTenant);
      return {
        tenantId: n(row.trainerId),
        tinNumber: trainerId,
        hotelDisplayName: name,
        trainerId,
        trainerDisplayName: name,
        logoUrl: row.logoUrl ? str(row.logoUrl) : null,
        threadId: row.threadId == null ? null : n(row.threadId),
        chatStatus: str(row.chatStatus) || "open",
        unreadFromTenant: unread,
        unreadFromTrainer: unread,
        updatedAt: row.updatedAt ? str(row.updatedAt) : null,
        lastMessage: row.lastMessage
          ? {
              body: str((row.lastMessage as Json).body),
              senderSide: str((row.lastMessage as Json).senderSide),
              createdAt: str((row.lastMessage as Json).createdAt),
            }
          : null,
      };
    });
  });
}

export async function fetchFeedbackThread(threadId: number): Promise<FeedbackThreadDetail> {
  const body = await apexGet<Json>(`/api/admin/chat/threads/${threadId}/`);
  const messages = Array.isArray(body.messages) ? (body.messages as Json[]) : [];
  const trainerId = n(body.trainerId ?? body.id ?? threadId);
  return {
    id: trainerId,
    tenantId: trainerId,
    tinNumber: str(body.trainerId ?? trainerId),
    hotelDisplayName: str(body.trainerDisplayName),
    status: status(body.status) || "open",
    messages: messages.map((message) => ({
      id: n(message.id),
      senderSide: lower(message.senderSide),
      tenantUserName: message.trainerUserName ? str(message.trainerUserName) : null,
      apexDisplayName: message.apexDisplayName ? str(message.apexDisplayName) : null,
      body: str(message.body),
      imageUrl: str(message.imageUrl) || null,
      createdAt: str(message.createdAt),
    })),
  };
}

export async function sendApexFeedback(threadId: number, body: string, imageUrl?: string) {
  await apexPost(`/api/admin/chat/threads/${threadId}/`, {
    body,
    imageUrl: imageUrl || "",
  });
  invalidateApexCaches("apex:feedback");
  invalidateApexCaches("apex:feedback-dir");
  invalidateApexCaches("apex:summary");
}

export async function startApexChatWithTenant(tinNumber: string, body: string) {
  return startApexChatWithTrainer(tinNumber, body);
}

export async function startApexChatWithTrainer(trainerId: string, body: string) {
  const text = body.trim();
  if (!text) throw new Error("Opening message is required");
  const created = await apexPost<Json>("/api/admin/chat/start/", {
    trainerId: Number(trainerId),
    body: text,
  });
  invalidateApexCaches("apex:feedback");
  invalidateApexCaches("apex:feedback-dir");
  invalidateApexCaches("apex:summary");
  const id = n(created.threadId ?? trainerId);
  return { id, tenantId: id };
}

export type BroadcastChatResult = {
  sentCount: number;
  failedCount: number;
  threadIds: number[];
  failures: { tinNumber: string; message: string }[];
};

export async function broadcastApexChatToTenants(
  tinNumbers: string[],
  body: string,
): Promise<BroadcastChatResult> {
  return broadcastApexChatToTrainers(tinNumbers, body);
}

export async function broadcastApexChatToTrainers(
  trainerIds: string[],
  body: string,
): Promise<BroadcastChatResult> {
  const text = body.trim();
  if (!text) throw new Error("Broadcast message is required");
  const ids = [...new Set(trainerIds.map((t) => t.trim()).filter(Boolean))];
  if (ids.length === 0) throw new Error("Select at least one trainer");
  const result = await apexPost<Json>("/api/admin/chat/broadcast/", {
    body: text,
    trainerIds: ids.map((id) => Number(id)).filter((n) => Number.isFinite(n)),
  });
  invalidateApexCaches("apex:feedback");
  invalidateApexCaches("apex:feedback-dir");
  invalidateApexCaches("apex:summary");
  return {
    sentCount: n(result.sent),
    failedCount: 0,
    threadIds: [],
    failures: [],
  };
}

export async function closeFeedbackThread(_threadId: number, _reason?: string) {
  // Admin chat threads stay open — no close endpoint on admin_api.
  invalidateApexCaches("apex:feedback");
  invalidateApexCaches("apex:feedback-dir");
}

export async function fetchFeedbackTenantContext(tinNumber: string) {
  return fetchTenantDetail(tinNumber);
}

/* ------------------------------------------------------------------ */
/* Users, audit, modules, signups                                     */
/* ------------------------------------------------------------------ */

export async function fetchTenantUsers(
  search?: string,
  trainerId?: string,
  options?: { loginDisabledOnly?: boolean; limit?: number },
): Promise<TenantUserMonitoringRow[]> {
  const rows = await fetchTrainerUsers(search, trainerId, options);
  return rows.map((row) => ({
    id: row.id,
    userName: row.userName,
    displayName: row.displayName ?? row.userName,
    role: row.role,
    tinNumber: row.trainerId,
    hotelDisplayName: row.trainerDisplayName,
    businessType: row.businessType,
    loginDisabled: row.loginDisabled,
    loginDisabledReason: row.loginDisabledReason,
    createdAt: row.createdAt,
  }));
}

export async function fetchTrainerUsers(
  search?: string,
  trainerId?: string,
  options?: { loginDisabledOnly?: boolean; limit?: number },
): Promise<TrainerUserMonitoringRow[]> {
  const disabledOnly = Boolean(options?.loginDisabledOnly);
  const limit = options?.limit ?? 500;
  const key = `apex:users:${(search || "").trim().toLowerCase()}:${trainerId || "all"}:${disabledOnly}:${limit}`;
  return dedupeApexRead(key, async () => {
    const page = await apexList<Json>("/api/admin/clients/", {
      search: (search || "").trim() || undefined,
      trainer: trainerId || undefined,
    });
    let rows = page.rows.map(
      (row): TrainerUserMonitoringRow => ({
        id: n(row.id),
        userName: str(row.userName ?? row.name),
        displayName: str(row.userName ?? row.name),
        role: str(row.role) || "Client",
        trainerId: str(row.trainerId),
        trainerDisplayName: str(row.trainerDisplayName),
        businessType: str(row.businessType) || "gym",
        loginDisabled: bool(row.loginDisabled),
        loginDisabledReason: row.loginDisabledReason
          ? str(row.loginDisabledReason)
          : null,
        createdAt: row.createdAt ? str(row.createdAt) : null,
        phone: row.phone ? str(row.phone) : null,
        email: row.email ? str(row.email) : null,
        mode: row.mode ? str(row.mode) : null,
        tinNumber: str(row.trainerId),
        hotelDisplayName: str(row.trainerDisplayName),
      }),
    );
    if (disabledOnly) rows = rows.filter((row) => row.loginDisabled);
    return rows.slice(0, limit);
  });
}

export async function fetchAuditLogs(limit = 100): Promise<AuditLogRow[]> {
  const key = `apex:audit:${limit}`;
  return dedupeApexRead(key, async () => {
    const page = await apexList<Json>("/api/admin/audit/", { limit });
    return page.rows.map((row) => ({
      id: n(row.id),
      action: str(row.action),
      targetTinNumber: row.targetTrainerId ? str(row.targetTrainerId) : null,
      targetUserId: row.targetUserId == null ? null : n(row.targetUserId),
      reason: row.reason ? str(row.reason) : null,
      apexMemberName: row.apexMemberName ? str(row.apexMemberName) : null,
      createdAt: str(row.createdAt),
      detail: row.targetLabel ? str(row.targetLabel) : undefined,
    }));
  });
}

export async function fetchSignupPipeline(limit = 50): Promise<SignupPipelineRow[]> {
  const rows = await fetchMonthlySignups();
  return rows.slice(0, limit).map(({ status: _s, subscriptionStatus: _sub, ...rest }) => rest);
}

/**
 * Signups for the current calendar month (pending, approved and rejected).
 */
export async function fetchMonthlySignups(): Promise<MonthlySignupRow[]> {
  const now = new Date();
  const key = `apex:signups:month:${now.getFullYear()}-${now.getMonth()}`;
  return dedupeApexRead(key, async () => {
    const page = await apexList<Json>("/api/admin/signups/");
    return page.rows
      .map((row) => {
        const trainerId = str(row.trainerId);
        return {
          tinNumber: trainerId,
          hotelDisplayName: str(row.trainerDisplayName),
          businessType: str(row.businessType) || "gym",
          ownerUserName: str(row.ownerUserName),
          managerUsername: null,
          setupFeeETB: n(row.setupFeeETB),
          paymentTransactionRef: row.paymentTransactionRef
            ? str(row.paymentTransactionRef)
            : null,
          paymentChannel: row.paymentChannel ? str(row.paymentChannel) : null,
          registeredAt: str(row.registeredAt),
          pendingSetupPaymentId:
            row.pendingSetupPaymentId == null ? null : n(row.pendingSetupPaymentId),
          salesAgentId: row.salesAgentId == null ? null : n(row.salesAgentId),
          salesAgentName: row.salesAgentName ? str(row.salesAgentName) : null,
          status: reviewStatus(row.status),
          subscriptionStatus: str(row.subscriptionStatus) || "setup_pending",
        };
      })
      .sort(
        (a, b) => new Date(b.registeredAt).getTime() - new Date(a.registeredAt).getTime(),
      );
  });
}

/* ------------------------------------------------------------------ */
/* Billing, modules, pricing                                          */
/* ------------------------------------------------------------------ */

/** The billing endpoint counts days from today; the console picks a calendar date. */
function trialDaysFromToday(value: string): number {
  const end = new Date(value);
  const today = new Date();
  end.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  const days = Math.round((end.getTime() - today.getTime()) / 86400000);
  if (days < 1 || days > 90) {
    throw new Error("A free trial ends 1 to 90 days from today.");
  }
  return days;
}

export async function updateTenantBilling(tinNumber: string, input: TenantBillingInput) {
  const id = await resolveTenantId(tinNumber);
  const patch: Json = {};
  if (input.isIllustrationTenant !== undefined) patch.is_illustration = input.isIllustrationTenant;
  if (input.billingHold !== undefined) {
    patch.billing_hold = input.billingHold;
    if (input.billingHold) patch.billing_hold_note = input.billingHoldNote ?? input.billingNotes ?? "";
  }
  if (input.yearlyFeeETB !== undefined) patch.annual_fee = input.yearlyFeeETB;
  if (input.setupFeeETB !== undefined) patch.setup_fee = input.setupFeeETB;
  if (input.freeTrialEndsAt !== undefined) {
    patch.free_trial_days = input.freeTrialEndsAt
      ? trialDaysFromToday(input.freeTrialEndsAt)
      : null;
  }
  if (Object.keys(patch).length) {
    await apexPatch(`/api/tenants/${id}/billing`, patch);
  }
  if (input.billingNotes !== undefined) {
    await apexPatch(`/api/tenants/${id}`, { subscription_note: input.billingNotes ?? "" });
  }
  afterBillingMutation();
}

/** Module display names ↔ the three switches the Django model stores. */
function modulePatch(modules: string[]): Json {
  const wanted = new Set(
    modules
      .map((m) => canonicalModuleName(m))
      .filter((name): name is string => Boolean(name)),
  );
  return {
    module_inventory: wanted.has("Inventory"),
    module_hr: wanted.has("HR Module"),
    sales_role_enabled: wanted.has("Sales Role"),
  };
}

export async function updateTenantModules(
  tinNumber: string,
  modules: string[],
  recalcFees?: boolean,
) {
  const id = await resolveTenantId(tinNumber);
  await apexPatch(`/api/tenants/${id}/modules`, {
    ...modulePatch(modules),
    apply_fee: recalcFees ?? false,
  });
  afterModuleMutation();
}

export async function applySuggestedTenantFees(tinNumber: string) {
  const id = await resolveTenantId(tinNumber);
  await apexPatch(`/api/tenants/${id}/billing`, { apply_fee: true });
  afterBillingMutation();
}

export async function syncTenantStaffModules(tinNumber: string) {
  const id = await resolveTenantId(tinNumber);
  await apexPatch(`/api/tenants/${id}/modules`, { sync_branches: true });
  afterModuleMutation();
}

export async function fetchPricingRules(): Promise<PricingRuleRow[]> {
  return dedupeApexRead("apex:pricing:all", async () => {
    const rows = await apexGet<Json[]>("/api/admin/pricing/");
    return (Array.isArray(rows) ? rows : []).map(mapPricingRule);
  });
}

export async function upsertPricingRule(input: PricingRuleInput): Promise<PricingRuleRow> {
  const yearly = input.yearlyFeeETB ?? input.yearlyFeeETB ?? 0;
  const body: Json = {
    setupFeeETB: input.setupFeeETB,
    yearlyFeeETB: yearly,
    description: input.description ?? "",
    isActive: input.isActive ?? true,
  };
  if (input.id) {
    await apexPatch(`/api/admin/pricing/${input.id}/`, body);
    afterPricingMutation();
    const rows = await fetchPricingRules();
    return rows.find((row) => row.id === input.id) ?? mapPricingRule({ id: input.id, ...body });
  }
  const saved = await apexPost<Json>("/api/admin/pricing/", body);
  afterPricingMutation();
  invalidateApexCaches("apex:pricing");
  return mapPricingRule({ ...body, id: saved.id });
}

export async function setPricingRuleActive(id: number, isActive: boolean) {
  await apexPatch(`/api/admin/pricing/${id}/`, { isActive });
  afterPricingMutation();
}

export async function deletePricingRule(id: number) {
  await apexDelete(`/api/admin/pricing/${id}/`);
  afterPricingMutation();
}

export async function fetchSignupPricingPreview(
  _businessType: string,
  modules: string[],
): Promise<SignupPricingPreview> {
  const data = await apexPost<Json>("/api/pricing/preview", modulePatch(modules));
  return {
    setupFeeETB: n(data.setup_fee),
    yearlyFeeETB: n(data.total_annual_fee),
    source: str((data.plan as Json)?.name ?? "Default plan"),
  };
}

/** Replace wholesaler logo only — does not change name, TIN, or business type. */
export async function updateTenantLogo(tinNumber: string, logoUrl: string) {
  const id = await resolveTenantId(tinNumber);
  await apexPatch(`/api/tenants/${id}`, { logo_url: logoUrl });
  invalidateApexListCache();
}

/* ------------------------------------------------------------------ */
/* Sales agents                                                       */
/* ------------------------------------------------------------------ */

export async function fetchApexSalesAgents(activeOnly = false): Promise<SalesAgentRow[]> {
  const key = `apex:sales-agents:${activeOnly ? "active" : "all"}`;
  return dedupeApexRead(key, async () => {
    const rows = await apexGet<Json[]>("/api/admin/sales-agents/", {
      active: activeOnly ? "true" : undefined,
    });
    const mapped = (Array.isArray(rows) ? rows : []).map(mapSalesAgent);
    return activeOnly ? mapped.filter((row) => row.isActive) : mapped;
  });
}

export async function fetchPublicSalesAgents(): Promise<SalesAgentRow[]> {
  return fetchApexSalesAgents(true);
}

export async function upsertSalesAgent(input: {
  id?: number;
  displayName: string;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  notes?: string | null;
  isActive?: boolean;
}): Promise<SalesAgentRow> {
  const body: Json = {
    name: input.displayName.trim(),
    phone: input.phone?.trim() || "",
  };
  if (input.id) {
    await apexPatch(`/api/admin/sales-agents/${input.id}/`, {
      ...body,
      isActive: input.isActive ?? true,
    });
    invalidateApexCaches("apex:sales-agents");
    const rows = await fetchApexSalesAgents();
    return (
      rows.find((row) => row.id === input.id) ??
      mapSalesAgent({ id: input.id, ...body, isActive: input.isActive ?? true })
    );
  }
  const saved = await apexPost<Json>("/api/admin/sales-agents/", body);
  invalidateApexCaches("apex:sales-agents");
  return mapSalesAgent({ id: saved.id, ...body, isActive: true, trainerCount: 0 });
}

export async function setSalesAgentActive(id: number, isActive: boolean) {
  await apexPatch(`/api/admin/sales-agents/${id}/`, { isActive });
  invalidateApexCaches("apex:sales-agents");
}

export async function deleteSalesAgent(id: number) {
  await apexDelete(`/api/admin/sales-agents/${id}/`);
  invalidateApexCaches("apex:sales-agents");
  invalidateApexCaches("apex:trainers");
}

/* ------------------------------------------------------------------ */
/* Onboarding                                                         */
/* ------------------------------------------------------------------ */

export async function fetchTenantsWithoutOwner(): Promise<TenantWithoutOwnerRow[]> {
  const page = await apexList<Json>("/api/tenants/without-owner", { limit: 500 });
  return page.rows.map((row) => ({
    id: n(row.id),
    tinNumber: str(row.tin),
    hotelDisplayName: str(row.name),
    businessType: bool(row.is_branch) ? "Branch" : "Company",
    hasStaffUsers: n(row.staff_count) > 0,
  }));
}

export async function fetchOwnerAccounts(search?: string): Promise<OwnerAccountRow[]> {
  const page = await apexList<Json>("/api/tenants/staff", {
    role: "OWNER",
    search: search?.trim() || undefined,
    limit: 500,
  });
  return page.rows.map((row) => ({
    id: n(row.id),
    userName: str(row.username),
    displayName: str(row.name) || null,
    phone: str(row.phone) || null,
    email: null,
    isActive: !bool(row.login_disabled) && bool(row.is_active),
    propertyCount: 1,
    createdAt: str(row.created_at ?? row.last_login ?? ""),
  }));
}

function moduleFlagsFromNames(modules: string[]): Json {
  return modulePatch(modules);
}

export async function apexCreateTenant(
  input: ApexCreateTenantInput,
): Promise<TenantOnboardingResult> {
  const body = await apexPost<{ data: Json; manager?: string }>("/api/tenants", {
    name: input.businessName,
    tin: input.tinNumber?.trim() || "",
    username: input.userName,
    password: input.password,
    logo_url: input.logoUrl ?? "",
    sales_agent: input.salesAgentId ?? null,
    ...moduleFlagsFromNames(input.modules),
  });
  const created = (body?.data ?? {}) as Json;
  afterOnboardingMutation();
  return {
    id: n(created.id),
    tinNumber: str(created.tin),
    hotelDisplayName: str(created.name),
    ownerUserName: input.userName,
    ownerRole: "OWNER",
    setupFeeETB: n(created.setup_fee),
    setupFeeApproved: Boolean(input.confirmPaymentReceived),
    userId: n((created.owner as Json | undefined)?.id ?? created.user_id),
  };
}

export async function apexCreateTenantOwner(
  input: ApexCreateTenantOwnerInput,
): Promise<TenantOnboardingResult> {
  const id = await resolveTenantId(input.tinNumber);
  const owner = await apexPost<Json>(`/api/tenants/${id}/owner`, {
    username: input.userName,
    password: input.password,
  });
  const detail = await apexGet<Json>(`/api/tenants/${id}`).catch(() => ({}) as Json);
  afterOnboardingMutation();
  return {
    id,
    tinNumber: str(detail.tin) || input.tinNumber,
    hotelDisplayName: str(detail.name),
    ownerUserName: str(owner.username ?? input.userName),
    ownerRole: "OWNER",
    setupFeeETB: n(detail.setup_fee),
    setupFeeApproved: Boolean(input.confirmPaymentReceived),
    userId: n(owner.id),
  };
}

export async function apexCreateOwnerAccount(
  input: ApexCreateOwnerAccountInput,
): Promise<OwnerAccountRow> {
  if (!input.linkTinNumber?.trim()) {
    throw new Error("Choose the wholesaler this owner signs into.");
  }
  const id = await resolveTenantId(input.linkTinNumber);
  const created = await apexPost<Json>(`/api/tenants/${id}/owner`, {
    username: input.userName,
    password: input.password,
    email: input.email ?? "",
  });
  afterOnboardingMutation();
  return {
    id: n(created.id),
    userName: str(created.username ?? input.userName),
    displayName: input.displayName ?? null,
    phone: input.phone ?? null,
    email: str(created.email) || null,
    isActive: true,
    propertyCount: 1,
    createdAt: str(created.created_at ?? ""),
  };
}

export async function apexLinkOwnerProperty(
  ownerAccountId: number,
  tinNumber: string,
  _label?: string | null,
) {
  const id = await resolveTenantId(tinNumber);
  await apexPost(`/api/tenants/${id}/owner/link`, { user_id: ownerAccountId, replace: false });
  afterOnboardingMutation();
}

export type PortfolioOwnerRow = {
  id: number;
  userName: string;
  displayName: string;
  email: string;
  lastLogin: string;
  mustChangePassword: boolean;
};

function portfolioOwnerFromJson(row: Json): PortfolioOwnerRow {
  return {
    id: n(row.id),
    userName: str(row.username),
    displayName: str(row.name) || str(row.username),
    email: str(row.email),
    lastLogin: str(row.last_login),
    mustChangePassword: Boolean(row.must_change_password),
  };
}

export async function fetchPortfolioOwner(
  tinNumber: string,
): Promise<PortfolioOwnerRow | null> {
  const id = await resolveTenantId(tinNumber);
  const data = await apexGet<Json | null>(`/api/tenants/${id}/owner`);
  return data ? portfolioOwnerFromJson(data) : null;
}

export async function updatePortfolioOwner(
  tinNumber: string,
  patch: { userName: string; email: string; password?: string },
): Promise<PortfolioOwnerRow> {
  const id = await resolveTenantId(tinNumber);
  const updated = await apexPatch<Json>(`/api/tenants/${id}/owner`, {
    username: patch.userName.trim(),
    email: patch.email.trim(),
  });
  if (patch.password?.trim()) {
    await apexPost(`/api/tenants/staff/${n(updated.id)}/reset-password`, {
      password: patch.password.trim(),
    });
  }
  afterOnboardingMutation();
  return portfolioOwnerFromJson(updated);
}

export async function deletePortfolioOwner(tinNumber: string) {
  const id = await resolveTenantId(tinNumber);
  await apexDelete(`/api/tenants/${id}/owner`);
  afterOnboardingMutation();
}

export { mapApexApiError };

/* ------------------------------------------------------------------ */
/* Branches — child tenants of one company                             */
/* ------------------------------------------------------------------ */

export type TenantBranchItem = {
  id: number;
  tinNumber: string;
  name: string;
  isMain: boolean;
  staffCount: number;
  accountStatus: string;
  moduleInventory: boolean;
  moduleHr: boolean;
  salesRoleEnabled: boolean;
  yearlyFeeETB: number;
  setupFeeETB: number;
};

export async function fetchTenantBranches(
  tenantId: number,
): Promise<TenantBranchItem[]> {
  const rows = await apexGet<Json[]>(`/api/tenants/${tenantId}/branches/`);
  return (Array.isArray(rows) ? rows : []).map((row) => ({
    id: n(row.id),
    tinNumber: str(row.tin),
    name: str(row.name),
    isMain: bool(row.is_main),
    staffCount: n(row.staff_count),
    accountStatus: status(row.account_status),
    moduleInventory: bool(row.module_inventory),
    moduleHr: bool(row.module_hr),
    salesRoleEnabled: bool(row.sales_role_enabled),
    yearlyFeeETB: n(row.annual_fee),
    setupFeeETB: n(row.setup_fee),
  }));
}

export type TenantBranchDraft = {
  name: string;
  tin: string;
  phone?: string;
  address?: string;
  username?: string;
  password?: string;
  module_inventory?: boolean;
  module_hr?: boolean;
  sales_role_enabled?: boolean;
};

export async function createTenantBranch(
  tenantId: number,
  draft: TenantBranchDraft,
): Promise<string> {
  const created = await apexPost<Json>(
    `/api/tenants/${tenantId}/branches/`,
    draft,
  );
  invalidateApexCaches();
  return str(created.tin);
}

export async function deleteTenantBranch(branchId: number): Promise<void> {
  await apexDelete(`/api/tenants/${branchId}/`);
  invalidateApexCaches();
}

/* ------------------------------------------------------------------ */
/* Owner-filed branch requests + multi-branch yearly payments         */
/* ------------------------------------------------------------------ */

export type BranchRequestRow = {
  id: number;
  parentId: number;
  parentName: string;
  parentTin: string;
  name: string;
  tinNumber: string;
  phone: string;
  address: string;
  vatRate: number;
  moduleInventory: boolean;
  moduleHr: boolean;
  salesRoleEnabled: boolean;
  makeMain: boolean;
  managerName: string;
  managerUsername: string;
  setupChannel: string;
  setupTransactionRef: string;
  setupAmountETB: number;
  status: string;
  note: string;
  decisionNote: string;
  createdBy: string;
  createdAt: string | null;
  decidedBy: string;
  decidedAt: string | null;
  createdBranchTin: string | null;
};

function mapBranchRequest(row: Json): BranchRequestRow {
  return {
    id: n(row.id),
    parentId: n(row.parent),
    parentName: str(row.parent_name),
    parentTin: str(row.parent_tin),
    name: str(row.name),
    tinNumber: str(row.tin),
    phone: str(row.phone),
    address: str(row.address),
    vatRate: n(row.vat_rate),
    moduleInventory: bool(row.module_inventory),
    moduleHr: bool(row.module_hr),
    salesRoleEnabled: bool(row.sales_role_enabled),
    makeMain: bool(row.make_main),
    managerName: str(row.manager_name),
    managerUsername: str(row.manager_username),
    setupChannel: str(row.setup_channel),
    setupTransactionRef: str(row.setup_transaction_ref),
    setupAmountETB: n(row.setup_amount),
    status: status(row.status),
    note: str(row.note),
    decisionNote: str(row.decision_note),
    createdBy: str(row.created_by),
    createdAt: row.created_at ? String(row.created_at) : null,
    decidedBy: str(row.decided_by),
    decidedAt: row.decided_at ? String(row.decided_at) : null,
    createdBranchTin: row.created_branch_tin ? str(row.created_branch_tin) : null,
  };
}

export async function fetchBranchRequests(options?: {
  status?: string;
  parentId?: number;
  search?: string;
}): Promise<BranchRequestRow[]> {
  const key = `apex:branch-requests:${options?.status || "all"}:${
    options?.parentId ?? "all"
  }:${(options?.search || "").trim().toLowerCase()}`;
  return dedupeApexRead(key, async () => {
    const page = await apexList<Json>("/api/tenants/branch-requests", {
      status: options?.status || undefined,
      parent: options?.parentId ?? undefined,
      search: (options?.search || "").trim() || undefined,
      limit: 200,
    });
    return page.rows.map(mapBranchRequest);
  });
}

export async function decideBranchRequest(
  id: number,
  decision: "APPROVED" | "REJECTED",
  note = "",
): Promise<BranchRequestRow> {
  const row = await apexPatch<Json>(`/api/tenants/branch-requests/${id}`, {
    decision,
    note,
  });
  invalidateApexCaches();
  return mapBranchRequest(row);
}

export type BranchPaymentLineRow = {
  lineId: number;
  tenantId: number;
  name: string;
  tinNumber: string;
  isMain: boolean;
  amountETB: number;
  years: number;
  status: string;
  coversUntil: string | null;
  approvedUntil: string | null;
  decisionNote: string;
};

export type BranchPaymentRow = {
  id: number;
  parentId: number;
  parentName: string;
  parentTin: string;
  transactionRef: string;
  channel: string;
  years: number;
  amountETB: number;
  approvedAmountETB: number;
  status: string;
  note: string;
  decisionNote: string;
  submittedBy: string;
  submittedAt: string | null;
  decidedBy: string;
  decidedAt: string | null;
  createdAt: string | null;
  branches: BranchPaymentLineRow[];
  includedCount: number;
  approvedCount: number;
};

function mapBranchPayment(row: Json): BranchPaymentRow {
  const lines = Array.isArray(row.branches) ? (row.branches as Json[]) : [];
  return {
    id: n(row.id),
    parentId: n(row.parent),
    parentName: str(row.parent_name),
    parentTin: str(row.parent_tin),
    transactionRef: str(row.transaction_ref),
    channel: str(row.channel),
    years: n(row.years),
    amountETB: n(row.amount),
    approvedAmountETB: n(row.approved_amount),
    status: status(row.status),
    note: str(row.note),
    decisionNote: str(row.decision_note),
    submittedBy: str(row.submitted_by),
    submittedAt: row.submitted_at ? String(row.submitted_at) : null,
    decidedBy: str(row.decided_by),
    decidedAt: row.decided_at ? String(row.decided_at) : null,
    createdAt: row.created_at ? String(row.created_at) : null,
    branches: lines.map((line) => ({
      lineId: n(line.line_id),
      tenantId: n(line.tenant),
      name: str(line.name),
      tinNumber: str(line.tin),
      isMain: bool(line.is_main),
      amountETB: n(line.amount),
      years: n(line.years),
      status: status(line.status),
      coversUntil: line.covers_until ? String(line.covers_until) : null,
      approvedUntil: line.approved_until ? String(line.approved_until) : null,
      decisionNote: str(line.decision_note),
    })),
    includedCount: n(row.included_count),
    approvedCount: n(row.approved_count),
  };
}

export async function fetchBranchPayments(options?: {
  status?: string;
  parentId?: number;
  search?: string;
}): Promise<BranchPaymentRow[]> {
  const key = `apex:branch-payments:${options?.status || "all"}:${
    options?.parentId ?? "all"
  }:${(options?.search || "").trim().toLowerCase()}`;
  return dedupeApexRead(key, async () => {
    const page = await apexList<Json>("/api/tenants/branch-payments", {
      status: options?.status || undefined,
      parent: options?.parentId ?? undefined,
      search: (options?.search || "").trim() || undefined,
      limit: 200,
    });
    return page.rows.map(mapBranchPayment);
  });
}

export async function decideBranchPayment(
  id: number,
  decision: "APPROVED" | "PARTIALLY_APPROVED" | "REJECTED",
  options?: { excludedLineIds?: number[]; includedLineIds?: number[]; note?: string },
): Promise<BranchPaymentRow> {
  const row = await apexPatch<Json>(`/api/tenants/branch-payments/${id}`, {
    decision,
    excluded_line_ids: options?.excludedLineIds,
    included_line_ids: options?.includedLineIds,
    note: options?.note || "",
  });
  invalidateApexCaches();
  return mapBranchPayment(row);
}

/* ------------------------------------------------------------------ */
/* Trainer portfolio — /api/admin/trainers/                            */
/* ------------------------------------------------------------------ */

function mapTrainerListItem(row: Json): TrainerListItem {
  const trainerId = str(row.trainerId ?? row.id);
  const name = str(row.trainerDisplayName ?? row.gymName ?? row.fullName ?? row.username);
  const yearly = n(row.yearlyFeeETB ?? row.yearlyFeeETB);
  const accountStatus = status(row.accountStatus) || "active";
  const subscriptionStatus = status(row.subscriptionStatus) || "active";
  return {
    trainerId,
    trainerDisplayName: name,
    businessType: row.businessType ? str(row.businessType) : "gym",
    accountStatus,
    subscriptionStatus,
    setupFeeApproved: bool(row.setupFeeApproved),
    setupFeeETB: n(row.setupFeeETB),
    yearlyFeeETB: yearly,
    ownerUserName: str(row.ownerUserName),
    createdAt: row.createdAt ? str(row.createdAt) : null,
    billingHold: bool(row.billingHold),
    isIllustrationTrainer: bool(row.isIllustrationTrainer),
    unreadFeedback: n(row.unreadFeedback),
    salesAgentId: row.salesAgentId == null ? null : n(row.salesAgentId),
    salesAgentName: row.salesAgentName ? str(row.salesAgentName) : null,
    freeTrialEndsAt: row.freeTrialEndsAt ? str(row.freeTrialEndsAt) : null,
    paidUntil: row.paidUntil ? str(row.paidUntil) : null,
    id: n(row.trainerId ?? row.id),
    tinNumber: trainerId,
    hotelDisplayName: name,
    billingState: subscriptionStatus,
    isIllustrationTenant: bool(row.isIllustrationTrainer),
    managerUsername: null,
    logoUrl: row.logoUrl ? str(row.logoUrl) : null,
    staffCount: n(row.clientCount ?? 0),
    branchCount: 0,
    lotCount: 0,
    stockValueETB: 0,
    isBranch: false,
    isMain: true,
  };
}

function mapTrainerDetail(row: Json): TrainerDetail {
  const base = mapTrainerListItem(row);
  const users = Array.isArray(row.users) ? (row.users as Json[]) : [];
  const payments = Array.isArray(row.recentPayments) ? (row.recentPayments as Json[]) : [];
  const snap = (row.operationalSnapshot ?? {}) as Json;
  return {
    ...base,
    modules: Array.isArray(row.modules) ? (row.modules as string[]) : [],
    logoUrl: row.logoUrl ? str(row.logoUrl) : null,
    suggestedSetupFeeETB: n(row.suggestedSetupFeeETB),
    suggestedYearlyFeeETB: n(row.suggestedYearlyFeeETB),
    feesManuallySet: bool(row.feesManuallySet),
    feesMatchCatalog: bool(row.feesMatchCatalog),
    subscriptionPaymentApproved: bool(row.subscriptionPaymentApproved),
    subscriptionPaidUntil: row.subscriptionPaidUntil ? str(row.subscriptionPaidUntil) : null,
    paidYearsCount: n(row.paidYearsCount),
    billingStartedAt: row.billingStartedAt ? str(row.billingStartedAt) : null,
    freeTrialEndsAt: row.freeTrialEndsAt ? str(row.freeTrialEndsAt) : null,
    billingNotes: row.billingNotes ? str(row.billingNotes) : null,
    paymentChannel: row.paymentChannel ? str(row.paymentChannel) : null,
    paymentTransactionRef: row.paymentTransactionRef ? str(row.paymentTransactionRef) : null,
    suspendedReason: row.suspendedReason ? str(row.suspendedReason) : null,
    bannedReason: row.bannedReason ? str(row.bannedReason) : null,
    users: users.map((u) => ({
      id: n(u.id),
      UserName: str(u.UserName ?? u.username),
      Role: str(u.Role ?? u.role) || "Trainer",
      loginDisabled: bool(u.loginDisabled),
      loginDisabledReason: u.loginDisabledReason ? str(u.loginDisabledReason) : null,
      createdAt: str(u.createdAt),
    })),
    recentPayments: payments.map((p) => ({
      id: n(p.id),
      paymentKind: lower(p.paymentKind) || "setup",
      amountETB: n(p.amountETB),
      status: reviewStatus(p.status),
      transactionRef: str(p.transactionRef),
      submittedAt: str(p.submittedAt),
    })),
    operationalSnapshot: {
      staffCount: n(snap.staffCount),
      ordersToday: n(snap.ordersToday),
      openOrders: n(snap.openOrders),
      pendingPurchaseRequests: n(snap.pendingPurchaseRequests),
      pendingStockOutRequests: n(snap.pendingStockOutRequests),
      pendingItemRegistrations: n(snap.pendingItemRegistrations),
      clientCount: n(snap.clientCount ?? row.clientCount),
      sessionCount: n(snap.sessionCount),
    },
    clientCount: n(row.clientCount ?? snap.clientCount),
    email: str(row.email),
    phone: str(row.phone),
    fullName: str(row.fullName),
    gymName: str(row.gymName),
    isLoginActive: row.isLoginActive === undefined ? true : bool(row.isLoginActive),
  };
}

export async function fetchTrainers(
  search?: string,
  _businessType?: string,
): Promise<TrainerListItem[]> {
  const key = `apex:trainers:${(search || "").trim().toLowerCase()}:${_businessType || "all"}`;
  return dedupeApexRead(key, async () => {
    const page = await apexList<Json>("/api/admin/trainers/", {
      search: (search || "").trim() || undefined,
    });
    return page.rows.map(mapTrainerListItem);
  });
}

export async function fetchTrainerDetail(trainerId: string): Promise<TrainerDetail> {
  const key = `apex:trainer:${trainerId}`;
  return dedupeApexRead(key, async () => {
    const row = await apexGet<Json>(`/api/admin/trainers/${trainerId}/`);
    return mapTrainerDetail(row);
  });
}

export async function apexCreateTrainer(input: {
  username: string;
  password: string;
  gym_name?: string;
  full_name?: string;
  phone?: string;
  email?: string;
  sales_agent_id?: number | null;
  trial_days?: number;
}): Promise<TrainerOnboardingResult> {
  const row = await apexPost<Json>("/api/admin/trainers/", {
    username: input.username,
    password: input.password,
    gym_name: input.gym_name || "",
    full_name: input.full_name || "",
    phone: input.phone || "",
    email: input.email || "",
    sales_agent_id: input.sales_agent_id ?? null,
    trial_days: input.trial_days ?? 30,
  });
  invalidateApexCaches("apex:trainers");
  invalidateApexCaches("apex:signups");
  invalidateApexCaches("apex:summary");
  const detail = mapTrainerDetail(row);
  return {
    trainerId: detail.trainerId,
    trainerDisplayName: detail.trainerDisplayName,
    ownerUserName: detail.ownerUserName,
    setupFeeETB: detail.setupFeeETB,
    yearlyFeeETB: detail.yearlyFeeETB,
    setupFeeApproved: detail.setupFeeApproved,
  };
}

export async function updateTrainerBilling(
  trainerId: string,
  input: TrainerBillingInput,
): Promise<TrainerDetail> {
  const row = await apexPatch<Json>(`/api/admin/trainers/${trainerId}/billing/`, {
    setupFeeETB: input.setupFeeETB,
    yearlyFeeETB: input.yearlyFeeETB,
    billingNotes: input.billingNotes,
    isIllustrationTrainer: input.isIllustrationTrainer,
    billingHold: input.billingHold,
    freeTrialEndsAt: input.freeTrialEndsAt,
    salesAgentId: input.salesAgentId,
  });
  invalidateApexCaches("apex:trainer");
  invalidateApexCaches("apex:trainers");
  invalidateApexCaches("apex:summary");
  return mapTrainerDetail(row);
}

export async function applySuggestedTrainerFees(trainerId: string): Promise<TrainerDetail> {
  const detail = await fetchTrainerDetail(trainerId);
  return updateTrainerBilling(trainerId, {
    setupFeeETB: detail.suggestedSetupFeeETB,
    yearlyFeeETB: detail.suggestedYearlyFeeETB,
  });
}

async function trainerAccessAction(
  trainerId: string,
  action: string,
  reason?: string,
): Promise<TrainerDetail> {
  const row = await apexPost<Json>(`/api/admin/trainers/${trainerId}/access/`, {
    action,
    reason: reason || "",
  });
  invalidateApexCaches("apex:trainer");
  invalidateApexCaches("apex:trainers");
  invalidateApexCaches("apex:summary");
  return mapTrainerDetail(row);
}

export async function suspendTrainer(trainerId: string, reason?: string) {
  return trainerAccessAction(trainerId, "suspend", reason);
}
export async function unsuspendTrainer(trainerId: string) {
  return trainerAccessAction(trainerId, "unsuspend");
}
export async function banTrainer(trainerId: string, reason?: string) {
  return trainerAccessAction(trainerId, "ban", reason);
}
export async function unbanTrainer(trainerId: string) {
  return trainerAccessAction(trainerId, "unban");
}
export async function deleteTrainer(trainerId: string, reason?: string) {
  return trainerAccessAction(trainerId, "delete", reason);
}
export async function restoreTrainer(trainerId: string) {
  return trainerAccessAction(trainerId, "restore");
}

export async function releaseTrainerHold(trainerId: string) {
  return trainerAccessAction(trainerId, "release_hold");
}

export async function fetchTrainerPaymentHistory(
  trainerId: string | number,
): Promise<TrainerPaymentRow[]> {
  const page = await apexList<Json>(`/api/admin/trainers/${trainerId}/payments/`);
  return page.rows.map((p) => ({
    id: n(p.id),
    paymentKind: lower(p.paymentKind) || "setup",
    amountETB: n(p.amountETB),
    status: reviewStatus(p.status),
    transactionRef: str(p.transactionRef),
    submittedAt: str(p.submittedAt),
  }));
}

export async function fetchFeedbackTrainerContext(trainerId: string) {
  return fetchTrainerDetail(trainerId);
}
