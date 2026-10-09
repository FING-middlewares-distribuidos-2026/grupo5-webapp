import { apiClient } from './apiClient.js';
import { mapUser } from './authService.js';

export function mapPost(post) {
  return {
    id: post.id,
    text: post.texto,
    createdAt: post.creado,
    author: mapUser(post.usuario),
    image: post.imagen,
  };
}

export const postsService = {
  list: async () => (await apiClient.listPosts()).contenido.map(mapPost),
  listPage: async (page = 0) => {
    const result = await apiClient.listPosts(page);
    return { posts: result.contenido.map(mapPost), last: result.ultima };
  },
  publish: async (text, image) => {
    let uploaded = null;
    if (image) {
      const result = await apiClient.uploadImage(image);
      uploaded = { refS3: result.refS3, contentType: result.contentType };
    }
    return mapPost(await apiClient.publishPost(text, uploaded));
  },
  readImage: async (image) => {
    const blob = await apiClient.readImage(image.refS3);
    // The download endpoint returns application/octet-stream.
    return new Blob([blob], { type: image.contentType });
  },
};
