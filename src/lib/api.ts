// Session token held strictly in JS memory (never localStorage/sessionStorage),
// backed by HttpOnly Secure SameSite=None Partitioned cookies on the server.
let memoryToken: string | null = null;

export function setMemoryToken(token: string | null) {
  memoryToken = token;
}

export function getMemoryToken(): string | null {
  return memoryToken;
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await response.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    const looksLikeHtml = /<\s*(?:html|head|body|!doctype)/i.test(text);
    if (looksLikeHtml) {
      data = {
        error:
          response.status === 403
            ? 'Access denied (HTTP 403). Please verify your credentials or refresh your session.'
            : `Server returned an unexpected error (HTTP ${response.status}). Please try again.`,
      };
    } else {
      data = { error: text || 'Unexpected server response.' };
    }
  }

  if (!response.ok) {
    throw new Error(data?.error || `Request failed with status ${response.status}`);
  }

  return data as T;
}
