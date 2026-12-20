export const STATUSES = ["DRAFT", "PENDING", "NEEDS_INFO", "APPROVED", "PAID", "REJECTED"];

export const ROLE_LABELS = { ADMIN: "Administrator", MANAGER: "Manager", EMPLOYEE: "Employee" };

export const MAX_RECEIPT_MB = 10;
export const MAX_TEAM_SIZE = 10;

export const CURRENCY_SYMBOLS = { INR: "₹", USD: "$", EUR: "€", GBP: "£", AED: "د.إ", SGD: "S$", JPY: "¥", AUD: "A$", CAD: "C$" };
export const formatMoney = (amount, currency = "INR") =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: currency === "JPY" ? 0 : 2 }).format(Number(amount) || 0);
