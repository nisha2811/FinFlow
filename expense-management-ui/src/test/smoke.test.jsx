import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const expense = { id: "e1", title: "Client lunch", amount: 1250.5, original_amount: 15, currency: "USD", exchange_rate: 83.5, flags: [{ code: "POLICY_LIMIT", severity: "warning", message: "Meal cap exceeded" }], awaiting: "MANAGER", needs_admin: false, can_review: true, can_edit: true, can_pay: false, category: "Food", description: "Team lunch", status: "PENDING", has_receipt: false, employee_id: "u-emp", employee_name: "Eve Employee", employee_email: "eve@example.com", created_at: "2026-12-01T10:00:00", expense_date: "2026-11-30" };
const budget = { id: "b1", name: "Food budget", scope_type: "ORG", scope_label: "Company-wide", category: null, amount: 50000, spent: 42000, remaining: 8000, percent: 84, state: "warning", is_active: true, month: "2026-12", days_in_month: 31 };
const analytics = {
  total_expenses: 3, approved: 1, rejected: 1, pending: 1, pending_approvals: 1, total_amount: 5000, pending_amount: 1250.5, approved_amount: 2000,
  highest_expense: 2500, most_used_category: "Food", approval_rate: 50, unassigned_employees: 2, employees: 4, managers: 1, team_size: 3,
  categories: [{ category: "Food", amount: 3000, count: 2 }, { category: "Travel", amount: 2000, count: 1 }],
  monthly: [{ month: "2026-11", label: "Nov 26", amount: 2000, approved: 1000, count: 2 }, { month: "2026-12", label: "Dec 26", amount: 3000, approved: 1000, count: 1 }],
  top_spenders: [{ employee: "Eve Employee", amount: 5000, count: 3 }], recent: [expense], budgets: [budget], needs_info: 1, drafts: 2, paid: 1, paid_amount: 500, awaiting_admin: 1,
  departments: [{ department: "Sales", amount: 3000, count: 2 }], comparison: { current_month: { amount: 3000, count: 2 }, previous_month: { amount: 2000, count: 1 }, same_month_last_year: { amount: 0, count: 0 }, mom_pct: 50, yoy_pct: null },
  summary: { count: 3, total_amount: 5000, by_status: { DRAFT: 0, PENDING: 1, NEEDS_INFO: 0, APPROVED: 1, PAID: 0, REJECTED: 1 }, amount_by_status: { DRAFT: 0, PENDING: 1250.5, NEEDS_INFO: 0, APPROVED: 2000, PAID: 0, REJECTED: 1750 } },
};
const users = [
  { id: "u-admin", name: "Root Admin", email: "admin@example.com", role: "ADMIN", is_active: true },
  { id: "u-mgr", name: "Mia Manager", email: "mia@example.com", role: "MANAGER", is_active: true },
  { id: "u-emp", name: "Eve Employee", email: "eve@example.com", role: "EMPLOYEE", is_active: true, manager_id: null },
];

const routes = (url) => {
  if (url.startsWith("/auth/profile")) return globalThis.__profile;
  if (url.includes("/dashboard")) return analytics;
  if (url.startsWith("/reports/overview")) return analytics;
  if (url.startsWith("/notifications")) return { unread_count: 1, data: [{ id: "n1", title: "Hello", message: "World", is_read: false, created_at: "2026-12-01T10:00:00" }] };
  if (url.endsWith("/comments")) return [{ id: "c1", body: "Please attach the invoice", kind: "INFO_REQUEST", author: "Mia Manager", author_role: "MANAGER", created_at: "2026-12-01T10:00:00" }];
  if (url.startsWith("/budgets")) return [budget];
  if (url.startsWith("/policies/check")) return { flags: expense.flags, impacts: [{ budget_id: "b1", label: "Food budget", amount: 50000, spent: 42000, after: 43250, remaining_after: 6750, exceeds: false }], blocked: false, needs_admin: true, admin_threshold: 25000, amount_inr: 30000 };
  if (url.startsWith("/policies")) return [{ id: "p1", name: "Meal cap", category: "Food", max_amount: 1500, action: "FLAG", is_active: true }];
  if (url.startsWith("/payments/summary")) return { unpaid_amount: 2000, unpaid_count: 1, paid_this_month_amount: 500, paid_this_month_count: 1 };
  if (url.startsWith("/settings/public")) return { categories: ["Food", "Travel"], exchange_rates: { INR: 1, USD: 83.5 }, admin_approval_threshold: 25000, escalation_days: 3, budget_warning_percent: 80 };
  if (url.startsWith("/settings")) return { categories: ["Food", "Travel"], exchange_rates: { INR: 1, USD: 83.5 }, admin_approval_threshold: 25000, escalation_days: 3, login_max_attempts: 5, login_lockout_minutes: 15, retention_days: 30, audit_retention_days: 0, budget_warning_percent: 80, digest_hour_utc: 4 };
  if (url.startsWith("/auth/preferences")) return { email_on_decision: true, email_on_approval_needed: true, email_on_comment: true, email_digest: true, email_monthly_report: false, email_configured: false };
  if (url.startsWith("/auth/delegation")) return { delegate_id: null, covering: [] };
  if (url.startsWith("/auth/managers")) return [{ id: "u-mgr2", name: "Max Manager", email: "max@example.com" }];
  if (url === "/expenses/trash") return { retention_days: 30, data: [{ ...expense, deleted_at: "2026-12-02T10:00:00" }] };
  if (url.endsWith("/timeline")) return [{ id: "t1", action: "EXPENSE_CREATED_WITH_RECEIPT", actor: "Eve Employee", created_at: "2026-12-01T10:00:00", details: {} }];
  if (/^\/expenses\/[\w-]+$/.test(url)) return expense;
  if (url.startsWith("/expenses")) return { data: [expense], total: 1, page: 1, pages: 1, limit: 10, summary: analytics.summary };
  if (url.startsWith("/auth/users")) return users;
  if (url.startsWith("/auth/employees")) return [users[2]];
  if (url.startsWith("/auth/team")) return { manager: { id: "u-mgr", name: "Mia" }, capacity: 10, employees: [users[2]] };
  if (url.startsWith("/audit")) return { total: 1, page: 1, limit: 20, actions: ["USER_LOGIN"], data: [{ id: "a1", action: "USER_LOGIN", user_name: "Root Admin", user_email: "admin@example.com", details: {}, ip_address: "127.0.0.1", created_at: "2026-12-01T10:00:00" }] };
  return {};
};

vi.mock("../api/api", () => {
  const respond = async (url) => ({ data: routes(url), headers: {} });
  return {
    TOKEN_KEY: "finflow-token", UNAUTHORIZED_EVENT: "finflow:unauthorized",
    default: { get: vi.fn((url) => respond(url)), post: vi.fn((url) => respond(url)), put: vi.fn(() => respond("/")), patch: vi.fn(() => respond("/")), delete: vi.fn(() => respond("/")) },
  };
});

import App from "../App";
import { AuthProvider } from "../context/AuthContext";
import { SettingsProvider } from "../context/SettingsContext";
import { ToastProvider } from "../context/ToastContext";
import { ColorModeProvider } from "../theme/ColorModeProvider";

const mount = (path, role) => {
  globalThis.__profile = { id: role === "ADMIN" ? "u-admin" : role === "MANAGER" ? "u-mgr" : "u-emp", name: `${role} User`, email: "x@example.com", role };
  localStorage.setItem("finflow-token", "t");
  window.history.pushState({}, "", path);
  return render(<ColorModeProvider><ToastProvider><AuthProvider><SettingsProvider><App /></SettingsProvider></AuthProvider></ToastProvider></ColorModeProvider>);
};

beforeEach(() => { localStorage.clear(); vi.spyOn(console, "error"); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const CASES = [
  ["ADMIN", "/dashboard", /Organisation overview/],
  ["ADMIN", "/approvals", /Approvals/],
  ["ADMIN", "/user-management", /User management/],
  ["ADMIN", "/team-assignments", /Team mapping/],
  ["ADMIN", "/audit-logs", /Audit log/],
  ["ADMIN", "/reports", /Reports & analytics/],
  ["ADMIN", "/create-expense", /New expense/],
  ["ADMIN", "/profile", /My profile/],
  ["ADMIN", "/budgets", /Budgets & policies/],
  ["ADMIN", "/payments", /Reimbursements/],
  ["ADMIN", "/settings", /Organisation-wide rules/],
  ["ADMIN", "/trash", /Trash/],
  ["ADMIN", "/expense/e1", /Discussion/],
  ["MANAGER", "/profile", /Approval delegation/],
  ["MANAGER", "/budgets", /Budgets & policies/],
  ["EMPLOYEE", "/budgets", /Budgets & policies/],
  ["EMPLOYEE", "/expense-reports", /404/],
  ["EMPLOYEE", "/create-expense", /Save as draft/],
  ["MANAGER", "/dashboard", /Team overview/],
  ["MANAGER", "/my-employees", /My team/],
  ["MANAGER", "/approvals", /Approvals/],
  ["EMPLOYEE", "/dashboard", /Your expenses/],
  ["EMPLOYEE", "/expenses", /My expenses/],
  ["EMPLOYEE", "/expense/e1", /Client lunch/],
  ["EMPLOYEE", "/expense/edit/e1", /Edit expense/],
  ["EMPLOYEE", "/no-such-page", /404/],
];

describe("every page renders for its role without crashing", () => {
  it.each(CASES)("%s %s", async (role, path, text) => {
    mount(path, role);
    await waitFor(() => expect(screen.getAllByText(text).length).toBeGreaterThan(0), { timeout: path === "/dashboard" ? 20000 : 8000 });
    const reactErrors = console.error.mock.calls.filter((c) => /Warning|Error|Uncaught|does not recognize|Invalid prop|Unknown prop|unique "key"/.test(String(c[0])) && !/act\(|not wrapped|ReactDOMTestUtils/.test(String(c[0])));
    expect(reactErrors).toEqual([]);
  }, 25000);
});

describe("login form", () => {
  it("renders a working show/hide password toggle", async () => {
    window.history.pushState({}, "", "/login");
    render(<ColorModeProvider><ToastProvider><AuthProvider><SettingsProvider><App /></SettingsProvider></AuthProvider></ToastProvider></ColorModeProvider>);
    const toggle = await screen.findByLabelText("Show password");
    const field = screen.getByLabelText(/^Password/, { selector: "input" });
    expect(field).toHaveAttribute("type", "password");
    toggle.click();
    await waitFor(() => expect(field).toHaveAttribute("type", "text"));
  });

  describe("role-based navigation and account selection", () => {
    it("shows employee links and keeps administration tools out of the employee menu", async () => {
      mount("/dashboard", "EMPLOYEE");
      const navigation = await screen.findByRole("navigation", { name: "Main", hidden: true });
      expect(within(navigation).getByRole("link", { name: /My expenses/, hidden: true })).toBeInTheDocument();
      expect(within(navigation).getByRole("link", { name: /New expense/, hidden: true })).toBeInTheDocument();
      expect(within(navigation).queryByRole("link", { name: /Reimbursements/, hidden: true })).not.toBeInTheDocument();
      expect(within(navigation).queryByRole("link", { name: /Expense reports/, hidden: true })).not.toBeInTheDocument();
    });

    it("places the desktop sidebar collapse control at the top and toggles it", async () => {
      mount("/dashboard", "ADMIN");
      const navigation = await screen.findByRole("navigation", { name: "Main", hidden: true });
      const collapse = within(navigation.parentElement).getByRole("button", { name: "Collapse navigation", hidden: true });
      fireEvent.click(collapse);
      expect(within(navigation.parentElement).getByRole("button", { name: "Expand navigation", hidden: true })).toBeInTheDocument();
    });

    it("lets a registrant choose an account type with keyboard-accessible buttons", async () => {
      mount("/register", "EMPLOYEE");
      const manager = screen.getByRole("button", { name: "Manager" });
      fireEvent.click(manager);
      expect(manager).toHaveAttribute("aria-pressed", "true");
    });
  });
});

describe("budget planner calculator", () => {
  it("computes remaining budget from the entered numbers", async () => {
    mount("/budgets", "EMPLOYEE");
    (await screen.findByRole("tab", { name: /Planner calculator/ })).click();
    await waitFor(() => expect(screen.getAllByText(/Left now/i).length).toBeGreaterThan(0));
    expect(screen.getAllByText(/₹38,000/).length).toBeGreaterThan(0); // 50,000 - 12,000 defaults
  });

  it("subtracts the what-if amount from remaining funds", async () => {
    mount("/budgets", "EMPLOYEE");
    (await screen.findByRole("tab", { name: /Planner calculator/ })).click();
    const planned = await screen.findByRole("spinbutton", { name: "What if I spend…" });
    fireEvent.change(planned, { target: { value: "10000" } });
    await waitFor(() => expect(screen.getAllByText(/₹28,000/).length).toBeGreaterThan(0));
  });
});

describe("expense budget preview", () => {
  it("shows remaining budget after the draft amount is entered", async () => {
    mount("/create-expense", "EMPLOYEE");
    fireEvent.click(await screen.findByRole("radio", { name: "Food" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Amount" }), { target: { value: "1000" } });
    expect(await screen.findByText(/6,750 budget left after expense/)).toBeInTheDocument();
  });
});

// describe("email verification page", () => {
//   it("confirms a valid link and offers sign-in", async () => {
//     window.history.pushState({}, "", "/verify-email/test-token");
//     render(<ColorModeProvider><ToastProvider><AuthProvider><SettingsProvider><App /></SettingsProvider></AuthProvider></ToastProvider></ColorModeProvider>);
//     await screen.findByText("Email verified");
//     expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
//   });
// });
describe("email verification page", () => {
  it("verifies a valid link and redirects to login with a success message", async () => {
    window.history.pushState({}, "", "/verify-email/test-token");

    render(
      <ColorModeProvider>
        <ToastProvider>
          <AuthProvider>
            <SettingsProvider>
              <App />
            </SettingsProvider>
          </AuthProvider>
        </ToastProvider>
      </ColorModeProvider>
    );

    // Verification API succeeds and the page redirects to /login?verified=true.
    expect(
      await screen.findByRole("status")
    ).toHaveTextContent(
      "Email verified successfully. Your account is active — sign in to continue."
    );

    expect(
      screen.getByRole("button", { name: "Sign in" })
    ).toBeInTheDocument();

    expect(window.location.pathname).toBe("/login");
    expect(window.location.search).toBe("?verified=true");
  });
});

describe("role-based access", () => {
  it("shows the admin dashboard immediately after login state resolves (no stale-role bug)", async () => {
    mount("/dashboard", "ADMIN");
    await waitFor(() => expect(screen.getAllByText(/Organisation overview/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/Your expenses/)).toBeNull();
  });
  it("redirects an employee away from admin-only pages", async () => {
    mount("/user-management", "EMPLOYEE");
    await waitFor(() => expect(window.location.pathname).toBe("/dashboard"));
  });
  it("sends unauthenticated visitors to the login page", async () => {
    window.history.pushState({}, "", "/dashboard");
    render(<ColorModeProvider><ToastProvider><AuthProvider><SettingsProvider><App /></SettingsProvider></AuthProvider></ToastProvider></ColorModeProvider>);
    await waitFor(() => expect(window.location.pathname).toBe("/login"));
    expect(screen.getByText(/Welcome back/)).toBeInTheDocument();
  });
});
