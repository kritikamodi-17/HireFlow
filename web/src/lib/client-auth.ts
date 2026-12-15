export function authHeaders(): HeadersInit {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("hireflow_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}
