import { render, screen, within, act, waitFor, fireEvent, userEvent, frontendModules, controller, post, deferred } from './helpers/frontend.mjs';
import assert from 'node:assert/strict';
import { before, test, mock } from 'node:test';
import React from 'react';

let LoginView, FeedView;
before(async () => {
  const modules = await frontendModules(['/src/views/LoginView.jsx', '/src/views/FeedView.jsx']);
  ({ LoginView } = modules[0]);
  ({ FeedView } = modules[1]);
});
const login = (state) => render(React.createElement(LoginView, { controller: state }));
const feed = (state) => render(React.createElement(FeedView, { controller: state }));

test('login displays Twitter and submits the entered credentials', async () => {
  const state = controller();
  login(state);
  const browser = userEvent.setup();
  assert.ok(screen.getByText('BIENVENIDO A TWITTER'));
  assert.equal(screen.queryByLabelText('Tu nombre'), null);
  await browser.type(screen.getByLabelText('Correo electrónico'), 'ana@example.test');
  await browser.type(screen.getByLabelText('Contraseña'), 'password-test');
  await browser.click(screen.getByRole('button', { name: 'Entrar a Twitter' }));
  assert.deepEqual(state.submitAuth.mock.calls[0].arguments, ['login', { name: '', email: 'ana@example.test', password: 'password-test' }]);
});

test('login shows the app version, defaulting to dev outside an image build', () => {
  login(controller());
  assert.ok(screen.getByText('dev'));
});

test('registration validates name and password and switches back to login', async () => {
  const state = controller();
  login(state);
  const browser = userEvent.setup();
  await browser.click(screen.getByRole('button', { name: 'Registrate gratis' }));
  assert.ok(screen.getByRole('heading', { name: 'Creá tu cuenta' }));
  const name = screen.getByLabelText('Tu nombre');
  const password = screen.getByLabelText('Contraseña');
  assert.equal(name.minLength, 2);
  assert.equal(name.maxLength, 50);
  assert.equal(password.minLength, 8);
  assert.equal(password.maxLength, 72);
  await browser.type(name, 'Ana Pérez');
  await browser.type(screen.getByLabelText('Correo electrónico'), 'ana@example.test');
  await browser.type(password, 'password-test');
  await browser.click(screen.getByRole('button', { name: 'Crear cuenta' }));
  assert.deepEqual(state.submitAuth.mock.calls[0].arguments, ['register', { name: 'Ana Pérez', email: 'ana@example.test', password: 'password-test' }]);
  await browser.click(screen.getByRole('button', { name: 'Iniciá sesión' }));
  assert.equal(screen.queryByLabelText('Tu nombre'), null);
  assert.equal(state.clearAuthError.mock.callCount(), 2);
});

test('invalid email prevents authentication and password visibility can be toggled', async () => {
  const state = controller();
  login(state);
  const browser = userEvent.setup();
  await browser.type(screen.getByLabelText('Correo electrónico'), 'invalid-email');
  const password = screen.getByLabelText('Contraseña');
  await browser.type(password, 'password-test');
  await browser.click(screen.getByRole('button', { name: 'Entrar a Twitter' }));
  assert.equal(state.submitAuth.mock.callCount(), 0);
  await browser.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
  assert.equal(password.type, 'text');
  await browser.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
  assert.equal(password.type, 'password');
});

test('authentication errors are announced and submission is disabled while busy', () => {
  const state = controller({ authError: 'Credenciales inválidas.', busy: true });
  login(state);
  assert.equal(screen.getByRole('alert').textContent, state.authError);
  assert.equal(screen.getByRole('button', { name: 'Un momento...' }).disabled, true);
});

test('empty feed welcomes the user and rejects empty or whitespace-only posts', async () => {
  const state = controller();
  feed(state);
  assert.ok(screen.getByRole('heading', { name: /Hola, Ana/ }));
  assert.ok(screen.getByText('Todavía no hay publicaciones. Compartí la primera idea de Twitter.'));
  const editor = screen.getByLabelText('Escribí tu publicación');
  assert.equal(editor.maxLength, 500);
  const publish = screen.getByRole('button', { name: 'Publicar' });
  assert.equal(publish.disabled, true);
  await userEvent.setup().type(editor, '   ');
  assert.equal(publish.disabled, true);
  fireEvent.submit(editor.closest('form'));
  assert.equal(state.publish.mock.callCount(), 0);
  await userEvent.setup().click(screen.getByRole('link', { name: 'Escribir algo' }));
  assert.equal(document.activeElement, editor);
});

test('successful text publication clears the editor and updates the counter', async () => {
  const state = controller();
  feed(state);
  const browser = userEvent.setup();
  const editor = screen.getByLabelText('Escribí tu publicación');
  await browser.type(editor, 'Mi primera idea');
  assert.ok(screen.getByText('15/500'));
  await browser.click(screen.getByRole('button', { name: 'Publicar' }));
  await waitFor(() => assert.equal(editor.value, ''));
  assert.deepEqual(state.publish.mock.calls[0].arguments, ['Mi primera idea', null]);
  assert.equal(screen.getByRole('button', { name: 'Publicar' }).disabled, true);
});

test('failed publication keeps the draft for a retry and displays the feed error', async () => {
  const state = controller({ publish: mock.fn(async () => false), feedError: 'No se pudo publicar.' });
  feed(state);
  const browser = userEvent.setup();
  const editor = screen.getByLabelText('Escribí tu publicación');
  await browser.type(editor, 'Borrador');
  await browser.click(screen.getByRole('button', { name: 'Publicar' }));
  assert.equal(editor.value, 'Borrador');
  assert.equal(screen.getByRole('alert').textContent, 'No se pudo publicar.');
});

test('image-only publication sends the selected file and releases its preview URL', async () => {
  const create = mock.method(URL, 'createObjectURL', () => 'blob:preview');
  const revoke = mock.method(URL, 'revokeObjectURL', () => {});
  const state = controller();
  feed(state);
  const browser = userEvent.setup();
  const file = new File(['image'], 'photo.png', { type: 'image/png' });
  await browser.upload(screen.getByLabelText('Agregar imagen'), file);
  assert.equal(screen.getByRole('img', { name: 'Vista previa de la imagen' }).getAttribute('src'), 'blob:preview');
  await browser.click(screen.getByRole('button', { name: 'Publicar' }));
  await waitFor(() => assert.equal(screen.queryByRole('img', { name: 'Vista previa de la imagen' }), null));
  assert.deepEqual(state.publish.mock.calls[0].arguments, ['', file]);
  assert.equal(screen.getByLabelText('Agregar imagen').files.length, 0);
  assert.equal(create.mock.callCount(), 1);
  assert.deepEqual(revoke.mock.calls[0].arguments, ['blob:preview']);
});

test('removing a selected image disables image-only publication', async () => {
  mock.method(URL, 'createObjectURL', () => 'blob:preview');
  const revoke = mock.method(URL, 'revokeObjectURL', () => {});
  feed(controller());
  const browser = userEvent.setup();
  await browser.upload(screen.getByLabelText('Agregar imagen'), new File(['image'], 'photo.png', { type: 'image/png' }));
  await browser.click(screen.getByRole('button', { name: 'Quitar imagen' }));
  assert.equal(screen.queryByRole('img'), null);
  assert.equal(screen.getByRole('button', { name: 'Publicar' }).disabled, true);
  assert.equal(revoke.mock.callCount(), 1);
});

test('feed renders authors and text and wires refresh, pagination, and both logout controls', async () => {
  const state = controller({ posts: [post()], hasMore: true });
  feed(state);
  assert.ok(screen.getByText('Publicación p1'));
  assert.ok(within(screen.getByRole('article')).getByText('Ana Pérez'));
  assert.equal(screen.queryByText(/Todavía no hay publicaciones/), null);
  const browser = userEvent.setup();
  await browser.click(screen.getByRole('button', { name: 'Actualizar' }));
  await browser.click(screen.getByRole('button', { name: 'Cargar más publicaciones' }));
  for (const button of screen.getAllByRole('button', { name: 'Cerrar sesión' })) await browser.click(button);
  assert.equal(state.refreshPosts.mock.callCount(), 1);
  assert.equal(state.loadMore.mock.callCount(), 1);
  assert.equal(state.logout.mock.callCount(), 2);
});

test('publishing and pagination buttons remain disabled while requests are pending', () => {
  feed(controller({ publishing: true, hasMore: true, loadingMore: true }));
  assert.equal(screen.getByRole('button', { name: 'Publicando...' }).disabled, true);
  assert.equal(screen.getByRole('button', { name: 'Cargando...' }).disabled, true);
});

test('own images load and revoke their object URLs on unmount', async () => {
  const image = { refS3: 'uploads/u1/image', contentType: 'image/png' };
  const read = mock.fn(async () => new Blob(['image'], { type: 'image/png' }));
  mock.method(URL, 'createObjectURL', () => 'blob:post');
  const revoke = mock.method(URL, 'revokeObjectURL', () => {});
  const view = feed(controller({ posts: [post('p1', { image })], readImage: read }));
  const element = await screen.findByRole('img', { name: 'Imagen publicada por Ana Pérez' });
  assert.equal(element.getAttribute('src'), 'blob:post');
  assert.deepEqual(read.mock.calls[0].arguments, [image]);
  view.unmount();
  assert.deepEqual(revoke.mock.calls[0].arguments, ['blob:post']);
});

test('images from another author load and revoke their object URLs on unmount', async () => {
  const image = { refS3: 'uploads/u2/image', contentType: 'image/png' };
  const read = mock.fn(async () => new Blob(['image'], { type: 'image/png' }));
  mock.method(URL, 'createObjectURL', () => 'blob:shared-post');
  const revoke = mock.method(URL, 'revokeObjectURL', () => {});
  const view = feed(controller({ posts: [post('p1', { author: { id: 'u2', name: 'Luis Gómez' }, image })], readImage: read }));
  const element = await screen.findByRole('img', { name: 'Imagen publicada por Luis Gómez' });
  assert.equal(element.getAttribute('src'), 'blob:shared-post');
  assert.equal(read.mock.callCount(), 1);
  assert.deepEqual(read.mock.calls[0].arguments, [image]);
  view.unmount();
  assert.deepEqual(revoke.mock.calls[0].arguments, ['blob:shared-post']);
});

test('image download errors are shown and a late response after unmount creates no URL', async () => {
  const image = { refS3: 'uploads/u1/image', contentType: 'image/png' };
  const pending = deferred();
  const read = mock.fn(async () => { throw new Error('No se pudo descargar.'); });
  const create = mock.method(URL, 'createObjectURL', () => 'blob:late');
  const state = controller({ posts: [post('p1', { image })], readImage: read });
  const first = feed(state);
  assert.equal((await screen.findByRole('status')).textContent, 'No se pudo descargar.');
  first.unmount();
  read.mock.mockImplementation(() => pending.promise);
  const second = feed(state);
  second.unmount();
  await act(async () => pending.resolve(new Blob(['image'])));
  assert.equal(create.mock.callCount(), 0);
});
