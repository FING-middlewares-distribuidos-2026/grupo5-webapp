import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createApiClient } from '../src/services/apiClient.js';
import { authService } from '../src/services/authService.js';
import { postsService, mapPost } from '../src/services/postsService.js';

const user = { id: 'u1', nombre: 'Ana Pérez', email: 'ana@example.test' };
const publication = { id: 'p1', texto: 'Hola', creado: '2026-10-08T12:00:00', usuario: user };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });

function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
}

test('registration calls the backend directly, maps nombre, and restores a Bearer session', async () => {
  const storage = memoryStorage();
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return url.endsWith('/auth/registro') ? json({ accessToken: 'jwt-test', usuario: user }, 201) : json(user);
  };
  const baseUrl = 'http://api.test/api/v1';
  const client = createApiClient({ storage, fetchImpl, baseUrl });
  assert.equal(await client.me(), null);
  assert.equal(calls.length, 0);
  assert.deepEqual(await client.register({ name: user.nombre, email: user.email, password: 'password-test' }), user);
  assert.equal(calls[0].url, 'http://api.test/api/v1/auth/registro');
  assert.deepEqual(JSON.parse(calls[0].options.body), { nombre: user.nombre, email: user.email, password: 'password-test' });
  assert.equal(calls[0].options.headers.has('Authorization'), false);
  const restored = createApiClient({ storage, fetchImpl, baseUrl });
  await restored.me();
  assert.equal(calls[1].url, 'http://api.test/api/v1/usuarios/me');
  assert.equal(calls[1].options.headers.get('Authorization'), 'Bearer jwt-test');
  await restored.logout();
  assert.equal(await restored.me(), null);
  assert.equal(storage.getItem('plaza.accessToken'), undefined);
  assert.equal(calls.length, 2);
});

test('a protected 401 discards the session while a failed login retains the backend message', async () => {
  const storage = memoryStorage();
  storage.setItem('plaza.accessToken', 'expired');
  let expired = 0;
  const client = createApiClient({ storage, onUnauthorized: () => expired++, fetchImpl: async () => json({ message: 'Se requiere autenticación.' }, 401) });
  await assert.rejects(client.listPosts(), { status: 401, message: 'Se requiere autenticación.' });
  assert.equal(expired, 1);
  assert.equal(await client.me(), null);
  await assert.rejects(client.login({ email: user.email, password: 'incorrect' }), { status: 401 });
  assert.equal(expired, 1);
});

test('validation, network, and non-JSON HTTP errors remain readable', async () => {
  const validation = createApiClient({ fetchImpl: async () => json({ message: 'Datos inválidos.', errors: [{ message: 'El nombre es obligatorio.' }] }, 400) });
  await assert.rejects(validation.register({}), { message: 'El nombre es obligatorio.', status: 400 });
  const unavailable = createApiClient({ fetchImpl: async () => new Response('<html>Error</html>', { status: 502 }) });
  await assert.rejects(unavailable.listPosts(), { message: 'No se pudo completar la solicitud (HTTP 502).' });
  const offline = createApiClient({ fetchImpl: async () => { throw new TypeError('Failed to fetch'); } });
  await assert.rejects(offline.listPosts(), /No se pudo conectar con el backend/);
});

test('pagination, multipart upload, binary image reads, and deletion use the backend contract', async () => {
  const storage = memoryStorage();
  storage.setItem('plaza.accessToken', 'jwt-test');
  const calls = [];
  const client = createApiClient({ storage, fetchImpl: async (url, options) => {
    calls.push({ url, options });
    if (options.method === 'DELETE') return new Response(null, { status: 204 });
    if (url.includes('/imagenes?')) return new Response(new Uint8Array([1, 2, 3]));
    return json({ contenido: [], ultima: true });
  } });
  await client.listPosts(2, 20);
  await client.uploadImage(new Blob(['image'], { type: 'image/png' }));
  const image = await client.readImage('uploads/u1/a b');
  await client.deletePost('p1');
  assert.ok(calls[0].url.endsWith('/publicaciones?pagina=2&tamanio=20'));
  assert.equal(calls[1].options.body.get('file').type, 'image/png');
  assert.equal(calls[1].options.headers.has('Content-Type'), false);
  assert.ok(calls[2].url.endsWith('/imagenes?key=uploads%2Fu1%2Fa%20b'));
  assert.deepEqual([...new Uint8Array(await image.arrayBuffer())], [1, 2, 3]);
  assert.equal(calls[3].options.method, 'DELETE');
  assert.ok(calls.every((call) => call.options.headers.get('Authorization') === 'Bearer jwt-test'));
});

test('services map DTOs and upload an image before publishing JSON', async () => {
  const calls = [];
  const fetchMock = mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/auth/login')) return json({ accessToken: 'jwt-test', usuario: user });
    if (url.endsWith('/imagenes')) return json({ refS3: 'uploads/u1/image', contentType: 'image/png', size: 5 }, 201);
    if (options.method === 'POST') return json({ ...publication, imagen: { refS3: 'uploads/u1/image', contentType: 'image/png' } }, 201);
    return json({ contenido: [publication], ultima: false });
  });
  try {
    assert.deepEqual(await authService.login({ email: user.email, password: 'password-test', name: 'ignored' }), { id: 'u1', name: 'Ana Pérez', email: user.email });
    assert.deepEqual(JSON.parse(calls[0].options.body), { email: user.email, password: 'password-test' });
    const post = await postsService.publish('Hola', new Blob(['image'], { type: 'image/png' }));
    assert.ok(calls[1].url.endsWith('/imagenes'));
    assert.ok(calls[2].url.endsWith('/publicaciones'));
    assert.deepEqual(JSON.parse(calls[2].options.body), { texto: 'Hola', imagen: { refS3: 'uploads/u1/image', contentType: 'image/png' } });
    assert.equal(post.author.name, 'Ana Pérez');
    assert.equal(post.createdAt, publication.creado);
    assert.deepEqual(await postsService.listPage(1), { posts: [mapPost(publication)], last: false });
  } finally {
    await authService.logout();
    fetchMock.mock.restore();
  }
});

test('an upload failure prevents publication creation', async () => {
  let calls = 0;
  const fetchMock = mock.method(globalThis, 'fetch', async () => {
    calls++;
    return json({ message: 'No se pudo acceder al almacenamiento de archivos.' }, 503);
  });
  try {
    await assert.rejects(postsService.publish('Hola', new Blob(['image'])), { status: 503 });
    assert.equal(calls, 1);
  } finally {
    fetchMock.mock.restore();
  }
});

test('malformed authentication and successful non-JSON responses are rejected', async () => {
  const client = createApiClient({ fetchImpl: async () => json({ usuario: user }) });
  await assert.rejects(client.login({ email: user.email, password: 'password-test' }), /sesión inválida/);
  assert.equal(await client.me(), null);
  const invalid = createApiClient({ fetchImpl: async () => new Response('<html>Not JSON</html>') });
  await assert.rejects(invalid.listPosts(), /respuesta inválida/);
});

test('403 errors retain the active session without announcing expiration', async () => {
  const storage = memoryStorage();
  storage.setItem('plaza.accessToken', 'jwt-test');
  let expired = 0;
  const client = createApiClient({ storage, onUnauthorized: () => expired++, fetchImpl: async () => json({ message: 'Sólo el autor puede leer el archivo.', code: 'not_file_owner' }, 403) });
  await assert.rejects(client.readImage('uploads/u2/image'), { status: 403, code: 'not_file_owner', message: 'Sólo el autor puede leer el archivo.' });
  assert.equal(expired, 0);
  assert.equal(storage.getItem('plaza.accessToken'), 'jwt-test');
});

test('a late 401 from a prior session cannot invalidate a newer login', async () => {
  const storage = memoryStorage();
  storage.setItem('plaza.accessToken', 'old-token');
  let resolve;
  const pending = new Promise((done) => { resolve = done; });
  let expired = 0;
  const client = createApiClient({ storage, onUnauthorized: () => expired++, fetchImpl: async (url) =>
    url.endsWith('/auth/login') ? json({ accessToken: 'new-token', usuario: user }) : pending });
  const oldRequest = client.me();
  await client.login({ email: user.email, password: 'password-test' });
  resolve(json({ message: 'Se requiere autenticación.' }, 401));
  await assert.rejects(oldRequest, { status: 401 });
  assert.equal(storage.getItem('plaza.accessToken'), 'new-token');
  assert.equal(expired, 0);
});

test('authentication continues in memory when browser session storage is blocked', async () => {
  const blocked = () => { throw new Error('Storage blocked'); };
  const calls = [];
  const client = createApiClient({ storage: { getItem: blocked, setItem: blocked, removeItem: blocked }, fetchImpl: async (url, options) => {
    calls.push(options);
    return url.endsWith('/auth/login') ? json({ accessToken: 'jwt-memory', usuario: user }) : json(user);
  } });
  await client.login({ email: user.email, password: 'password-test' });
  assert.deepEqual(await client.me(), user);
  assert.equal(calls[1].headers.get('Authorization'), 'Bearer jwt-memory');
  await client.logout();
  assert.equal(await client.me(), null);
});

test('aborted requests show a timeout message instead of a technical error', async () => {
  const client = createApiClient({ fetchImpl: async () => { throw new DOMException('Timed out', 'AbortError'); } });
  await assert.rejects(client.listPosts(), /El backend tardó demasiado en responder/);
});

test('text-only publication omits imagen and image downloads preserve bytes with the declared MIME type', async () => {
  const calls = [];
  const fetchMock = mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    if (url.includes('/imagenes?')) return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'Content-Type': 'application/octet-stream' } });
    return json(publication, 201);
  });
  try {
    await postsService.publish('Sólo texto', null);
    assert.deepEqual(JSON.parse(calls[0].options.body), { texto: 'Sólo texto' });
    const image = await postsService.readImage({ refS3: 'uploads/u1/image', contentType: 'image/png' });
    assert.equal(image.type, 'image/png');
    assert.deepEqual([...new Uint8Array(await image.arrayBuffer())], [137, 80, 78, 71]);
    assert.equal(calls.length, 2);
  } finally {
    fetchMock.mock.restore();
  }
});
