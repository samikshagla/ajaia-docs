import type {
  DocumentDetailResponse,
  DocumentRole,
  DocumentRecord,
  DocumentShareItem,
  DocumentsListResponse,
  ShareRole,
  User,
} from '../types';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, options);

  if (response.status === 204) {
    return undefined as T;
  }

  let body: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    body = await response.json();
  }

  if (!response.ok) {
    const errPayload = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiClientError(
      response.status,
      errPayload?.code ?? 'REQUEST_FAILED',
      errPayload?.message ?? `Request failed with status ${response.status}.`,
    );
  }

  return body as T;
}

function authHeaders(userId: string, extra: Record<string, string> = {}): HeadersInit {
  return {
    'X-User-Id': userId,
    ...extra,
  };
}

export async function fetchUsers(): Promise<User[]> {
  const data = await requestJson<{ users: User[] }>('/api/users');
  return data.users;
}

export async function fetchDocuments(userId: string): Promise<DocumentsListResponse> {
  return requestJson<DocumentsListResponse>('/api/documents', {
    headers: authHeaders(userId),
  });
}

export async function fetchDocument(
  userId: string,
  documentId: string,
): Promise<DocumentDetailResponse> {
  return requestJson<DocumentDetailResponse>(`/api/documents/${encodeURIComponent(documentId)}`, {
    headers: authHeaders(userId),
  });
}

export async function createDocument(
  userId: string,
  payload: { title?: string; contentHtml?: string } = {},
): Promise<{ document: DocumentRecord; role: DocumentRole }> {
  return requestJson<{ document: DocumentRecord; role: DocumentRole }>('/api/documents', {
    method: 'POST',
    headers: authHeaders(userId, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
}

export async function updateDocument(
  userId: string,
  documentId: string,
  payload: { title?: string; contentHtml?: string },
): Promise<{ document: DocumentRecord; role: DocumentRole }> {
  return requestJson<{ document: DocumentRecord; role: DocumentRole }>(
    `/api/documents/${encodeURIComponent(documentId)}`,
    {
      method: 'PATCH',
      headers: authHeaders(userId, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteDocument(userId: string, documentId: string): Promise<void> {
  await requestJson<void>(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
    headers: authHeaders(userId),
  });
}

export async function importDocument(
  userId: string,
  file: File,
  title?: string,
): Promise<{ document: DocumentRecord; role: DocumentRole }> {
  const formData = new FormData();
  formData.append('file', file);
  if (title && title.trim().length > 0) {
    formData.append('title', title.trim());
  }

  return requestJson<{ document: DocumentRecord; role: DocumentRole }>('/api/documents/import', {
    method: 'POST',
    headers: authHeaders(userId),
    body: formData,
  });
}

export async function upsertShare(
  userId: string,
  documentId: string,
  targetUserId: string,
  role: ShareRole,
): Promise<DocumentShareItem[]> {
  const data = await requestJson<{ shares: DocumentShareItem[] }>(
    `/api/documents/${encodeURIComponent(documentId)}/shares`,
    {
      method: 'PUT',
      headers: authHeaders(userId, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ userId: targetUserId, role }),
    },
  );
  return data.shares;
}

export async function revokeShare(
  userId: string,
  documentId: string,
  targetUserId: string,
): Promise<DocumentShareItem[]> {
  const data = await requestJson<{ shares: DocumentShareItem[] }>(
    `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(targetUserId)}`,
    {
      method: 'DELETE',
      headers: authHeaders(userId),
    },
  );
  return data.shares;
}
