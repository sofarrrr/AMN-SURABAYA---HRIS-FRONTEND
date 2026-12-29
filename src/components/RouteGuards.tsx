import { Navigate, Outlet } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import Perizinan from '../pages/Perizinan';
import { getRolePath } from '../utils/roles';

export function SuperAdminOnly() {
  const { user } = useAuth();
  return user?.role === 'Super Admin'
    ? <Outlet />
    : <Navigate to={`/${getRolePath(user?.role)}/dashboard`} replace />;
}

export function ReviewerOnly() {
  const { user } = useAuth();
  return user && user.role !== 'Karyawan'
    ? <Perizinan />
    : <Navigate to={`/${getRolePath(user?.role)}/dashboard`} replace />;
}
