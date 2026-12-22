import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Building2,
  CreditCard,
  FileText,
  LayoutDashboard,
  MessageCircle,
  Tags,
  UserPlus,
  Users,
  Handshake,
} from "lucide-react";

export type ApexNavBadgeKey =
  | "pendingSetupPayments"
  | "pendingYearlyPayments"
  | "setupPendingTenants"
  | "inactiveTenants"
  | "unreadFeedback"
  | "disabledUsers";

export type ApexNavItem = {
  id: string;
  href: string;
  label: string;
  icon: LucideIcon;
  matchPrefix?: boolean;
  badgeKey?: ApexNavBadgeKey;
};

export const APEX_MAIN_NAV: ApexNavItem[] = [
  { id: "overview", href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  {
    id: "reports",
    href: "/reports",
    label: "Analytics",
    icon: BarChart3,
    matchPrefix: true,
  },
  {
    id: "trainers",
    href: "/trainers",
    label: "All trainers",
    icon: Building2,
    matchPrefix: true,
  },
  {
    id: "users",
    href: "/users",
    label: "Clients",
    icon: Users,
    matchPrefix: true,
    badgeKey: "disabledUsers",
  },
];

export const APEX_MONITORING_NAV: ApexNavItem[] = [
  {
    id: "pricing",
    href: "/pricing",
    label: "Pricing catalog",
    icon: Tags,
  },
  {
    id: "sales-agents",
    href: "/sales-agents",
    label: "Sales Agents",
    icon: Handshake,
  },
  {
    id: "audit",
    href: "/audit",
    label: "Audit log",
    icon: FileText,
    matchPrefix: true,
  },
];

export const APEX_ACTION_NAV: ApexNavItem[] = [
  {
    id: "setup-payments",
    href: "/payments/setup",
    label: "Setup payments",
    icon: UserPlus,
    badgeKey: "pendingSetupPayments",
  },
  {
    id: "yearly-payments",
    href: "/payments/yearly",
    label: "Yearly payments",
    icon: CreditCard,
    badgeKey: "pendingYearlyPayments",
  },
  {
    id: "signups",
    href: "/signups",
    label: "New signups",
    icon: UserPlus,
    badgeKey: "setupPendingTenants",
  },
  {
    id: "inactive-trainers",
    href: "/trainers?filter=inactive",
    label: "Inactive trainers",
    icon: Users,
    badgeKey: "inactiveTenants",
  },
  {
    id: "feedback",
    href: "/feedback",
    label: "Trainer chat",
    icon: MessageCircle,
    matchPrefix: true,
    badgeKey: "unreadFeedback",
  },
];
