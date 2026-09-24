import { createToken, login, publicUser, register, userFromToken } from '../services/authService.js';

const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

function setSession(response, user) {
  response.cookie('plaza_session', createToken(user), { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
}

export async function registerAction(request, response) {
  const user = await register(request.body);
  setSession(response, user);
  response.status(201).json({ user: publicUser(user) });
}

export async function loginAction(request, response) {
  const user = await login(request.body);
  setSession(response, user);
  response.json({ user: publicUser(user) });
}

export async function meAction(request, response) {
  const user = await userFromToken(request.cookies.plaza_session);
  response.json({ user: user ? publicUser(user) : null });
}

export async function logoutAction(_request, response) {
  response.clearCookie('plaza_session', cookieOptions);
  response.status(204).end();
}
