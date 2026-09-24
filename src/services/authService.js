import { dataClient, isDemoMode } from '../data/dataClient.js';

export const authService = {
  isDemoMode,
  currentUser: async () => (await dataClient.me()).user,
  login: async (values) => (await dataClient.login(values)).user,
  register: async (values) => (await dataClient.register(values)).user,
  logout: () => dataClient.logout(),
};
