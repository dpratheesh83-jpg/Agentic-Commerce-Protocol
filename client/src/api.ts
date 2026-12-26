interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

interface ApiSuccessBody<T> {
  success: boolean;
  data: T;
}

/** All browser requests are relative so Vite can proxy them in previews. */
export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });
  const body = (await response.json().catch(() => null)) as
    | (ApiSuccessBody<T> & ApiErrorBody)
    | null;
  if (!response.ok || !body?.success) {
    throw new Error(body?.error?.message || `Request failed (${response.status})`);
  }
  return body.data;
}

export function post<T>(path: string, body: unknown): Promise<T> {
  return apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });
}
