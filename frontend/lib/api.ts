const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("kaizen_token") : null;

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.detail || "Une erreur est survenue.", res.status);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

async function requestForm<T>(path: string, formData: FormData, method: string = "POST"): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("kaizen_token") : null;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.detail || "Une erreur est survenue.", res.status);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

/** Télécharge un fichier binaire (PDF, document) protégé par le Bearer token. */
async function downloadFile(path: string, filename: string): Promise<void> {
  const token = typeof window !== "undefined" ? localStorage.getItem("kaizen_token") : null;

  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.detail || "Une erreur est survenue.", res.status);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Récupère un fichier binaire protégé (PDF, image) pour un aperçu affiché
 * dans l'application (visionneuse en modal) — ne navigue jamais vers une
 * autre page/onglet, contrairement à viewFile. */
async function fetchBlob(path: string): Promise<Blob> {
  const token = typeof window !== "undefined" ? localStorage.getItem("kaizen_token") : null;

  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.detail || "Une erreur est survenue.", res.status);
  }

  return res.blob();
}

/** Ouvre un fichier binaire (PDF, image) dans un nouvel onglet pour aperçu, sans forcer le téléchargement. */
async function viewFile(path: string): Promise<void> {
  const token = typeof window !== "undefined" ? localStorage.getItem("kaizen_token") : null;

  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.detail || "Une erreur est survenue.", res.status);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  postForm: <T>(path: string, formData: FormData) => requestForm<T>(path, formData, "POST"),
  download: downloadFile,
  view: viewFile,
  fetchBlob,
};
