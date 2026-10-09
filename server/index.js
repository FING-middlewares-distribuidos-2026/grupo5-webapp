import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loginAction, logoutAction, meAction, registerAction } from './controllers/authController.js';
import { listAction, publishAction } from './controllers/postsController.js';
import { HttpError } from './services/httpError.js';

const app = express();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const action = (handler) => (request, response, next) => Promise.resolve(handler(request, response)).catch(next);

app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.use(cookieParser());
app.use('/uploads', express.static(path.resolve('uploads')));

app.post('/api/auth/register', action(registerAction));
app.post('/api/auth/login', action(loginAction));
app.get('/api/auth/me', action(meAction));
app.post('/api/auth/logout', action(logoutAction));
app.get('/api/posts', action(listAction));
app.post('/api/posts', upload.single('image'), action(publishAction));

app.use('/api', (_request, _response, next) => next(new HttpError(404, 'Ruta no encontrada.')));
app.use(express.static(path.join(root, 'dist')));
app.get('*', (_request, response) => response.sendFile(path.join(root, 'dist', 'index.html')));

app.use((error, _request, response, _next) => {
  if (error instanceof multer.MulterError) {
    return response.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'La imagen no puede superar los 5 MB.' : 'No se pudo subir la imagen.' });
  }
  if (error instanceof SyntaxError && 'body' in error) return response.status(400).json({ error: 'Datos inválidos.' });
  if (error.status) return response.status(error.status).json({ error: error.message });
  console.error(error);
  return response.status(500).json({ error: 'Ocurrió un error en el servidor.' });
});

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`Twitter API lista en http://127.0.0.1:${port}`));
