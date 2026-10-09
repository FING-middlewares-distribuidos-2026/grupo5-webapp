export const SESSION_EXPIRED_EVENT = 'plaza:session-expired';
const TOKEN_KEY = 'plaza.accessToken';

function sessionStorage() {
  try { return typeof window === 'undefined' ? null : window.sessionStorage; } catch { return null; }
}

export function createApiClient({
  fetchImpl = (...args) => fetch(...args),
  storage = sessionStorage(),
  baseUrl = import.meta.env?.VITE_API_BASE_URL || 'http://10.66.50.2:8080/api/v1',
  onUnauthorized = () => {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  },
} = {}) {
  let token = null;
  try { token = storage?.getItem(TOKEN_KEY) || null; } catch { /* Keep the session in memory if storage is blocked. */ }

  function saveToken(value) {
    token = value;
    try {
      if (value) storage?.setItem(TOKEN_KEY, value);
      else storage?.removeItem(TOKEN_KEY);
    } catch { /* The current tab can still use the in-memory token. */ }
  }

  async function request(path, { authenticated = true, binary = false, ...options } = {}) {
    const headers = new Headers(options.headers);
    const requestToken = authenticated ? token : null;
    if (requestToken) headers.set('Authorization', `Bearer ${requestToken}`);
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 30000);
    try {
      const response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}${path}`, {
        ...options, headers, credentials: 'omit', signal: abort.signal,
      });
      if (response.ok && binary) return await response.blob();
      const body = response.status === 204 ? '' : await response.text();
      let data = null;
      try { data = body ? JSON.parse(body) : null; } catch { /* Error responses may contain HTML. */ }
      if (!response.ok) {
        if (response.status === 401 && requestToken && requestToken === token) {
          saveToken(null);
          onUnauthorized();
        }
        const details = data?.errors?.map((error) => error.message).filter(Boolean).join(' ');
        const error = new Error(details || data?.message || data?.error || `No se pudo completar la solicitud (HTTP ${response.status}).`);
        error.status = response.status;
        error.code = data?.code;
        throw error;
      }
      if (body && !data) throw new Error('El servidor devolvió una respuesta inválida.');
      return data;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('El backend tardó demasiado en responder. Intentá nuevamente.');
      if (error instanceof TypeError) throw new Error('No se pudo conectar con el backend. Revisá la conexión e intentá nuevamente.');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  const postJson = (path, values, options = {}) => request(path, {
    ...options, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
  });

  async function authenticate(path, values) {
    const data = await postJson(path, values, { authenticated: false });
    if (!data?.accessToken || !data?.usuario) throw new Error('El servidor devolvió una sesión inválida.');
    saveToken(data.accessToken);
    return data.usuario;
  }

  return {
    me: () => token ? request('/usuarios/me') : Promise.resolve(null),
    login: ({ email, password }) => authenticate('/auth/login', { email, password }),
    register: ({ name, email, password }) => authenticate('/auth/registro', { nombre: name, email, password }),
    // There is no backend logout or refresh endpoint.
    logout: async () => saveToken(null),
    listPosts: (page = 0, size = 20) => request(`/publicaciones?pagina=${page}&tamanio=${size}`),
    getPost: (id) => request(`/publicaciones/${encodeURIComponent(id)}`),
    deletePost: (id) => request(`/publicaciones/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    publishPost: (text, image) => postJson('/publicaciones', { texto: text, ...(image ? { imagen: image } : {}) }),
    uploadImage: (file) => {
      const body = new FormData();
      body.append('file', file);
      return request('/imagenes', { method: 'POST', body });
    },
    readImage: (key) => request(`/imagenes?key=${encodeURIComponent(key)}`, { binary: true }),
  };
}

export const apiClient = createApiClient();
