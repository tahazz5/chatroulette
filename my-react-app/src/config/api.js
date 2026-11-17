const apiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '') || '/api';

export async function apiCall(path, options = {}) {
  const headers = new Headers(options.headers);
  const token = localStorage.getItem('authToken');
  headers.set('Accept', 'application/json');
  if (options.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${apiUrl}${path}`, { ...options, headers });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || `Erreur du serveur (${response.status}).`);
  }
  return data ?? {};
}
