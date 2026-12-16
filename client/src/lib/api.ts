const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function getSocketBaseUrl(): string {
  const configured = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL;
  return (configured || window.location.origin).replace(/\/+$/, '');
}

export function getPublicFrontendOrigin(): string {
  const configured = import.meta.env.VITE_PUBLIC_URL;
  return (configured || window.location.origin).replace(/\/+$/, '');
}

export function isLocalOrigin(origin: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(origin);
}
