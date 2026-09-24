import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createUser, findUserByEmail, findUserById } from '../data/usersRepository.js';
import { HttpError } from './httpError.js';

const jwtSecret = process.env.JWT_SECRET || 'plaza-local-development-only-secret';
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET debe configurarse en producción.');
}

export function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

export async function register({ name, email, password } = {}) {
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (cleanName.length < 2 || cleanName.length > 50) throw new HttpError(400, 'El nombre debe tener entre 2 y 50 caracteres.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 254) throw new HttpError(400, 'Ingresá un correo válido.');
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) throw new HttpError(400, 'La contraseña debe tener entre 8 y 72 caracteres.');
  if (await findUserByEmail(cleanEmail)) throw new HttpError(409, 'Ya existe una cuenta con ese correo.');
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await createUser({ name: cleanName, email: cleanEmail, passwordHash });
  if (!user) throw new HttpError(409, 'Ya existe una cuenta con ese correo.');
  return user;
}

export async function login({ email, password } = {}) {
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const user = await findUserByEmail(cleanEmail);
  if (!user || typeof password !== 'string' || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Correo o contraseña incorrectos.');
  }
  return user;
}

export function createToken(user) {
  return jwt.sign({ sub: user.id }, jwtSecret, { expiresIn: '7d' });
}

export async function userFromToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, jwtSecret);
    return await findUserById(payload.sub);
  } catch {
    return null;
  }
}
