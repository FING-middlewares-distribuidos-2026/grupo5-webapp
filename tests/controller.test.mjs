import { renderHook, act, waitFor, frontendModules, post, user, deferred } from './helpers/frontend.mjs';
import assert from 'node:assert/strict';
import { before, beforeEach, test, mock } from 'node:test';

let useAppController, authService, postsService, SESSION_EXPIRED_EVENT;
before(async () => {
  const modules = await frontendModules(['/src/controllers/useAppController.js', '/src/services/authService.js', '/src/services/postsService.js', '/src/services/apiClient.js']);
  ({ useAppController } = modules[0]);
  ({ authService } = modules[1]);
  ({ postsService } = modules[2]);
  ({ SESSION_EXPIRED_EVENT } = modules[3]);
});
beforeEach(() => {
  mock.method(authService, 'currentUser', async () => null);
  mock.method(authService, 'login', async () => user);
  mock.method(authService, 'register', async () => user);
  mock.method(authService, 'logout', async () => {});
  mock.method(postsService, 'listPage', async () => ({ posts: [post()], last: true }));
  mock.method(postsService, 'publish', async () => post('new'));
});

async function mount({ authenticated = false } = {}) {
  if (authenticated) authService.currentUser.mock.mockImplementation(async () => user);
  const hook = renderHook(useAppController);
  await waitFor(() => assert.equal(hook.result.current.ready, true));
  if (authenticated) await waitFor(() => assert.equal(hook.result.current.posts.length, 1));
  return hook;
}

test('initial session loading waits for the backend and anonymous users do not fetch the feed', async () => {
  const pending = deferred();
  authService.currentUser.mock.mockImplementation(() => pending.promise);
  const { result } = renderHook(useAppController);
  assert.equal(result.current.ready, false);
  await act(async () => pending.resolve(null));
  assert.equal(result.current.ready, true);
  assert.equal(result.current.user, null);
  assert.equal(postsService.listPage.mock.callCount(), 0);
});

test('restored sessions load the feed and stop the refresh interval on unmount', async () => {
  let refresh;
  const interval = mock.method(window, 'setInterval', (callback, milliseconds) => {
    refresh = callback;
    assert.equal(milliseconds, 20000);
    return 123;
  });
  const clear = mock.method(window, 'clearInterval', () => {});
  const hook = await mount({ authenticated: true });
  assert.deepEqual(hook.result.current.user, user);
  assert.deepEqual(postsService.listPage.mock.calls[0].arguments, [0]);
  await act(async () => refresh());
  assert.equal(postsService.listPage.mock.callCount(), 2);
  assert.equal(interval.mock.callCount(), 1);
  hook.unmount();
  assert.deepEqual(clear.mock.calls[0].arguments, [123]);
});

test('session restoration errors leave the login ready and show the error', async () => {
  authService.currentUser.mock.mockImplementation(async () => { throw new Error('Backend sin conexión.'); });
  const { result } = await mount();
  assert.equal(result.current.user, null);
  assert.equal(result.current.authError, 'Backend sin conexión.');
});

test('login marks the request busy and fetches the feed after success', async () => {
  const pending = deferred();
  authService.login.mock.mockImplementation(() => pending.promise);
  const { result } = await mount();
  const values = { email: user.email, password: 'password-test' };
  let submission;
  act(() => { submission = result.current.submitAuth('login', values); });
  assert.equal(result.current.busy, true);
  await act(async () => { pending.resolve(user); assert.equal(await submission, true); });
  assert.equal(result.current.busy, false);
  assert.deepEqual(result.current.user, user);
  assert.deepEqual(authService.login.mock.calls[0].arguments, [values]);
  await waitFor(() => assert.equal(result.current.posts.length, 1));
});

test('registration uses the registration service and clears prior authentication errors', async () => {
  authService.login.mock.mockImplementation(async () => { throw new Error('Credenciales inválidas.'); });
  const { result } = await mount();
  await act(async () => assert.equal(await result.current.submitAuth('login', {}), false));
  assert.equal(result.current.authError, 'Credenciales inválidas.');
  assert.equal(result.current.busy, false);
  await act(async () => assert.equal(await result.current.submitAuth('register', { name: user.name }), true));
  assert.equal(authService.register.mock.callCount(), 1);
  assert.equal(result.current.authError, '');
  assert.deepEqual(result.current.user, user);
});

test('feed errors preserve loaded posts and are cleared by a successful refresh', async () => {
  const { result } = await mount({ authenticated: true });
  postsService.listPage.mock.mockImplementation(async () => { throw new Error('No se pudo cargar el feed.'); });
  await act(async () => result.current.refreshPosts());
  assert.equal(result.current.feedError, 'No se pudo cargar el feed.');
  assert.equal(result.current.posts[0].id, 'p1');
  postsService.listPage.mock.mockImplementation(async () => ({ posts: [post('p2')], last: true }));
  await act(async () => result.current.refreshPosts());
  assert.equal(result.current.feedError, '');
  assert.equal(result.current.posts[0].id, 'p2');
});

test('pagination appends unique posts and refresh reloads all previously loaded pages', async () => {
  postsService.listPage.mock.mockImplementation(async (page) => page === 0
    ? { posts: [post()], last: false }
    : { posts: [post(), post('p2')], last: true });
  const { result } = await mount({ authenticated: true });
  assert.equal(result.current.hasMore, true);
  await act(async () => result.current.loadMore());
  assert.deepEqual(result.current.posts.map((item) => item.id), ['p1', 'p2']);
  assert.equal(result.current.hasMore, false);
  assert.equal(result.current.loadingMore, false);
  await act(async () => result.current.refreshPosts());
  assert.deepEqual(postsService.listPage.mock.calls.slice(-2).map((call) => call.arguments), [[0], [1]]);
  const calls = postsService.listPage.mock.callCount();
  await act(async () => result.current.loadMore());
  assert.equal(postsService.listPage.mock.callCount(), calls);
});

test('pagination prevents duplicate requests and allows retrying a failed page', async () => {
  const pending = deferred();
  postsService.listPage.mock.mockImplementation(async (page) => page === 0 ? { posts: [post()], last: false } : pending.promise);
  const { result } = await mount({ authenticated: true });
  let loading;
  act(() => { loading = result.current.loadMore(); });
  assert.equal(result.current.loadingMore, true);
  await act(async () => { await result.current.loadMore(); await result.current.refreshPosts(); });
  assert.equal(postsService.listPage.mock.callCount(), 2);
  await act(async () => { pending.reject(new Error('Página no disponible.')); await loading; });
  assert.equal(result.current.loadingMore, false);
  assert.equal(result.current.feedError, 'Página no disponible.');
  postsService.listPage.mock.mockImplementation(async () => ({ posts: [post('p2')], last: true }));
  await act(async () => result.current.loadMore());
  assert.deepEqual(postsService.listPage.mock.calls.at(-1).arguments, [1]);
  assert.equal(result.current.feedError, '');
});

test('publishing marks the request pending and moves the returned post to the front without duplicates', async () => {
  const { result } = await mount({ authenticated: true });
  const pending = deferred();
  postsService.publish.mock.mockImplementation(() => pending.promise);
  let publishing;
  act(() => { publishing = result.current.publish('Texto actualizado', null); });
  assert.equal(result.current.publishing, true);
  await act(async () => { pending.resolve(post('p1', { text: 'Texto actualizado' })); assert.equal(await publishing, true); });
  assert.equal(result.current.publishing, false);
  assert.equal(result.current.posts.length, 1);
  assert.equal(result.current.posts[0].text, 'Texto actualizado');
  postsService.publish.mock.mockImplementation(async () => post('new'));
  await act(async () => result.current.publish('Nueva publicación', null));
  assert.deepEqual(result.current.posts.map((item) => item.id), ['new', 'p1']);
});

test('publication failures return false and preserve the loaded feed', async () => {
  const { result } = await mount({ authenticated: true });
  postsService.publish.mock.mockImplementation(async () => { throw new Error('No se pudo publicar.'); });
  await act(async () => assert.equal(await result.current.publish('Hola', null), false));
  assert.equal(result.current.feedError, 'No se pudo publicar.');
  assert.equal(result.current.publishing, false);
  assert.equal(result.current.posts[0].id, 'p1');
});

test('logout clears the session and ignores a pending feed response', async () => {
  const { result } = await mount({ authenticated: true });
  const pending = deferred();
  postsService.listPage.mock.mockImplementation(() => pending.promise);
  let refresh;
  act(() => { refresh = result.current.refreshPosts(); });
  await act(async () => result.current.logout());
  await act(async () => { pending.resolve({ posts: [post('late')], last: false }); await refresh; });
  assert.equal(authService.logout.mock.callCount(), 1);
  assert.equal(result.current.user, null);
  assert.deepEqual(result.current.posts, []);
  assert.equal(result.current.hasMore, false);
});

test('session expiration resets the feed and ignores an in-flight publication', async () => {
  const { result } = await mount({ authenticated: true });
  const pending = deferred();
  postsService.publish.mock.mockImplementation(() => pending.promise);
  let publishing;
  act(() => { publishing = result.current.publish('Hola', null); });
  act(() => window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT)));
  await act(async () => { pending.resolve(post('late')); assert.equal(await publishing, false); });
  assert.equal(result.current.user, null);
  assert.deepEqual(result.current.posts, []);
  assert.equal(result.current.publishing, false);
  assert.equal(result.current.authError, 'Tu sesión venció. Iniciá sesión nuevamente.');
  act(() => result.current.clearAuthError());
  assert.equal(result.current.authError, '');
});

test('newer feed responses win when refresh requests complete out of order', async () => {
  const { result } = await mount({ authenticated: true });
  const old = deferred();
  const latest = deferred();
  let calls = 0;
  postsService.listPage.mock.mockImplementation(() => ++calls === 1 ? old.promise : latest.promise);
  let first, second;
  act(() => { first = result.current.refreshPosts(); second = result.current.refreshPosts(); });
  await act(async () => { latest.resolve({ posts: [post('latest')], last: true }); await second; });
  await act(async () => { old.resolve({ posts: [post('old')], last: false }); await first; });
  assert.deepEqual(result.current.posts.map((item) => item.id), ['latest']);
  assert.equal(result.current.hasMore, false);
});
