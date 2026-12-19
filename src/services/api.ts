const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// Strictly in-memory token holder (never persisted in localStorage or sessionStorage).
// Long-lived refresh sessions rely exclusively on HttpOnly server-managed cookies.
let inMemoryAccessToken: string | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(access: string | null): void {
  inMemoryAccessToken = access;
}

export function clearAuthTokens(): void {
  inMemoryAccessToken = null;
}

export async function refreshSession<TUser = unknown>(): Promise<{ user: TUser; accessToken: string } | null> {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'DashamargStudio',
      },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      clearAuthTokens();
      return null;
    }
    const data = (await res.json()) as { user: TUser; accessToken: string };
    setAccessToken(data.accessToken);
    return data;
  } catch {
    return null;
  }
}

export async function apiFetch<T = unknown>(
  endpoint: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'DashamargStudio');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (res.status === 401 && retryOn401) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiFetch<T>(endpoint, options, false);
    }
  }

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const payload = await res.json();
      if (payload.error) errMsg = payload.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(errMsg);
  }

  return res.json() as Promise<T>;
}

// Authenticated via HttpOnly cookie automatically; zero ?token= exposure in DOM URLs.
export function buildMediaUrl(endpointPath: string): string {
  return `${API_BASE}${endpointPath}`;
}

export async function downloadAuthenticatedFile(
  endpointPath: string,
  fallbackFileName: string,
  retryOn401 = true
): Promise<void> {
  const token = getAccessToken();
  const headers = new Headers();
  headers.set('X-Requested-With', 'DashamargStudio');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${endpointPath}`, {
    method: 'GET',
    credentials: 'include',
    headers,
  });

  if (res.status === 401 && retryOn401) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return downloadAuthenticatedFile(endpointPath, fallbackFileName, false);
    }
  }

  if (!res.ok) {
    let errMsg = `Download failed (${res.status})`;
    try {
      const payload = await res.json();
      if (payload.error) errMsg = payload.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(errMsg);
  }

  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const resolvedName = (match?.[1] || fallbackFileName).trim();

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = resolvedName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}
