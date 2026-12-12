/**
 * Base URL of the FastAPI backend, read from CARBONBOQ_API_URL.
 * Accepts a bare host ("carbonboq-api.onrender.com", as a host's dashboard shows it) and
 * trailing slashes, so a pasted value works as-is.
 */
export function apiBaseUrl(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "http://127.0.0.1:8000";
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return withScheme.replace(/\/+$/, "");
}
