STATUSES = ["DRAFT", "PENDING", "NEEDS_INFO", "APPROVED", "PAID", "REJECTED"]
# Statuses that count as committed spend for budgets and comparisons.
COMMITTED = ["PENDING", "NEEDS_INFO", "APPROVED", "PAID"]
EDITABLE = ["DRAFT", "NEEDS_INFO", "PENDING"]

DEFAULT_CATEGORIES = ["Food", "Travel", "Accommodation", "Medical", "Office", "Software", "Training", "Other"]

# INR per 1 unit of currency. Indicative defaults - administrators maintain real rates in Settings.
DEFAULT_EXCHANGE_RATES = {
    "INR": 1.0, "USD": 83.5, "EUR": 90.0, "GBP": 106.0, "AED": 22.7,
    "SGD": 62.0, "JPY": 0.55, "AUD": 54.5, "CAD": 61.0,
}
