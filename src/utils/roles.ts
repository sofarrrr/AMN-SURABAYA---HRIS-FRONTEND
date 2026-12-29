export const isDirectorRole = (role?: string | null) =>
  role === 'Direktur' || role === 'Super Admin';

export const getRolePath = (role?: string | null) =>
  role === 'Super Admin' ? 'super-admin' : (role || '').toLowerCase();
