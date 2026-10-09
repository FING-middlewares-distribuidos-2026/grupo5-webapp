import { apiClient } from './apiClient.js';

export function mapUser(user) {
  return user ? { id: user.id, name: user.nombre, email: user.email } : null;
}

export const authService = {
  currentUser: async () => mapUser(await apiClient.me()),
  login: async (values) => mapUser(await apiClient.login(values)),
  register: async (values) => mapUser(await apiClient.register(values)),
  logout: () => apiClient.logout(),
};
