import { dataClient } from '../data/dataClient.js';

export const postsService = {
  list: async () => (await dataClient.listPosts()).posts,
  publish: async (text, image) => (await dataClient.publishPost(text, image)).post,
};
