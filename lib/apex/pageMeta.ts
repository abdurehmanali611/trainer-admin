export type ApexPageMeta = {
  title: string;
  description: string;
};

export function getApexPageMeta(
  pathname: string,
  searchParams: URLSearchParams,
): ApexPageMeta {
  if (pathname === "/dashboard") {
    return {
      title: "Overview",
      description: "Platform health and pending work at a glance",
    };
  }
  if (pathname === "/trainers") {
    if (
      searchParams.get("filter") === "inactive" ||
      searchParams.get("filter") === "setup_pending"
    ) {
      return {
        title: "Inactive trainers",
        description: "Suspended, banned, and deleted trainers",
      };
    }
    return {
      title: "Trainers",
      description: "Search and manage every trainer account",
    };
  }
  if (pathname.startsWith("/trainers/")) {
    return {
      title: "Trainer detail",
      description: "Billing, access control, and clients",
    };
  }
  if (pathname === "/payments/setup") {
    return {
      title: "Setup payments",
      description: "Review and approve one-time setup fee submissions",
    };
  }
  if (pathname === "/payments/yearly" || pathname === "/payments/yearly") {
    return {
      title: "Yearly payments",
      description: "Review and approve trainer yearly fees to apex",
    };
  }
  if (pathname === "/payments") {
    return {
      title: "Setup payments",
      description: "Review and approve one-time setup fee submissions",
    };
  }
  if (pathname === "/feedback") {
    return {
      title: "Trainer chat",
      description: "Two-way conversations with trainers — start or continue any thread",
    };
  }
  if (pathname === "/users") {
    if (searchParams.get("filter") === "disabled") {
      return {
        title: "Disabled clients",
        description: "Client accounts with login disabled across all trainers",
      };
    }
    return {
      title: "Clients",
      description: "Monitor client accounts across trainers",
    };
  }
  if (pathname === "/audit") {
    return {
      title: "Audit log",
      description: "Apex team actions on trainers, clients, and billing",
    };
  }
  if (pathname === "/signups") {
    return {
      title: "New signups",
      description: "Registrations awaiting setup fee approval",
    };
  }
  if (pathname === "/sales-agents") {
    return {
      title: "Sales Agents",
      description: "Register the field team who close trainer deals",
    };
  }
  if (pathname === "/pricing") {
    return {
      title: "Pricing catalog",
      description: "Setup and yearly fees for trainer plans",
    };
  }
  if (pathname.startsWith("/feedback/")) {
    return {
      title: "Conversation",
      description: "Chat with the trainer in real time",
    };
  }
  return {
    title: "Dashboard",
    description: "Trainer platform management",
  };
}
