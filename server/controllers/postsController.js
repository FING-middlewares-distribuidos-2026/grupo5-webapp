import { userFromToken } from '../services/authService.js';
import { listPosts, publishPost } from '../services/postsService.js';
import { HttpError } from '../services/httpError.js';

export async function listAction(request, response) {
  const user = await userFromToken(request.cookies.plaza_session);
  if (!user) throw new HttpError(401, 'Iniciá sesión para ver las publicaciones.');
  response.json({ posts: await listPosts() });
}

export async function publishAction(request, response) {
  const user = await userFromToken(request.cookies.plaza_session);
  if (!user) throw new HttpError(401, 'Iniciá sesión para publicar.');
  const post = await publishPost({ authorId: user.id, text: request.body.text, image: request.file });
  response.status(201).json({ post });
}
