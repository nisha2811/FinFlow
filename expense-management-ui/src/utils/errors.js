/** Turn any API/axios error into a short, human readable message. */
export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  if (error.code === "ERR_NETWORK") return "Cannot reach the server. Check your connection and try again.";
  if (error.code === "ECONNABORTED") return "The request timed out. Please try again.";
  const detail = error.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : null;
        const msg = item.msg || "Invalid value";
        return field && field !== "body" ? `${String(field).replace(/_/g, " ")}: ${msg}` : msg;
      })
      .join(" · ");
  }
  return fallback;
}
