import { createPost, listPosts } from '../data/postsRepository.js';
import { identifyImage, saveImage } from '../data/imagesRepository.js';
import { HttpError } from './httpError.js';

export { listPosts };

export async function publishPost({ authorId, text, image }) {
  const cleanText = typeof text === 'string' ? text.trim() : '';
  if (cleanText.length > 500) throw new HttpError(400, 'El texto no puede superar los 500 caracteres.');
  if (!cleanText && !image) throw new HttpError(400, 'Escribí algo o agregá una imagen.');

  let imageUrl = null;
  if (image) {
    const type = identifyImage(image);
    if (!type) throw new HttpError(400, 'La imagen debe ser JPG, PNG, WEBP o GIF.');
    imageUrl = await saveImage(image, type);
  }
  return createPost({ authorId, text: cleanText, imageUrl });
}
