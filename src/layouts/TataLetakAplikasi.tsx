import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { Sidebar } from '../components/Sidebar';
import { Avatar } from '../components/UI';
import { getHomeConfig } from '../data/homeConfig';
import { getRolePath } from '../utils/roles';
import { PermitNotifications } from '../components/PermitNotifications';
import { useData } from '../hooks/useData';

export default function TataLetakAplikasi() {
  const { user, logout } = useAuth();
  const { notifications, permits, markNotificationRead } = useData();
  const navigate = useNavigate();
  const { role } = useParams();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const homePage = location.pathname.endsWith('/home');
  const dashboardPage = location.pathname.endsWith('/dashboard');
  const homeNavigation = user ? getHomeConfig(user.role, user.name).headerLinks : [];
  const relevantNotifications = notifications.filter((item) =>
    item.recipientName === user?.name || item.recipientRoles?.includes(user?.role)
  );
  const userNotifications = relevantNotifications;
  const notificationUserId = String(user?.id || user?.email || user?.name || '');
  const unreadCount = relevantNotifications.filter((item) => !item.readBy?.includes(notificationUserId)).length;
  const findNotificationPermitId = (item) => item.permitId || permits.find((permit) =>
    (item.message?.includes(permit.employee) || permit.employee === item.recipientName)
      && item.message?.includes(permit.type)
  )?.id;
  const getNotificationPath = (item) => {
    const permitId = findNotificationPermitId(item);
    if (!permitId) return `/${getRolePath(user?.role)}/permits`;
    return `/${getRolePath(user?.role)}/permits/${permitId}`;
  };
  const contentHorizontalPadding = homePage
    ? 'px-5 sm:px-8 lg:px-[min(7vw,100px)]'
    : 'px-3 sm:px-5 lg:px-7';

  useEffect(() => {
    if (!profileMenuOpen) return undefined;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProfileMenuOpen(false);
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    if (!notificationsOpen) return undefined;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !notificationsRef.current?.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotificationsOpen(false);
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [notificationsOpen]);

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role !== getRolePath(user.role)) {
    return <Navigate to={`/${getRolePath(user.role)}/dashboard`} replace />;
  }

  return (
    <div className={`${collapsed ? 'md:grid-cols-[minmax(0,1fr)]' : 'md:grid-cols-[232px_minmax(0,1fr)]'} min-h-dvh w-full bg-white md:grid`}>
      <PermitNotifications />
      <Sidebar
        role={user.role}
        open={open}
        collapsed={collapsed}
        onClose={() => setOpen(false)}
        onToggleCollapse={() => setCollapsed((value) => !value)}
      />

      <div className={`${collapsed ? 'md:col-start-1' : 'md:col-start-2'} ${dashboardPage ? 'min-h-0' : 'min-h-dvh'} min-w-0`}>
        <header className="sticky top-0 z-30 flex h-[86px] items-center justify-between gap-4 bg-white px-3 sm:px-5 lg:px-7">
          <button
            className="-ml-2 grid size-12 shrink-0 place-items-center rounded-lg text-[#b91c1c] hover:bg-[#fff5e0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b91c1c] md:hidden"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? 'Tutup menu' : 'Buka menu'}
            aria-expanded={open}
          >
            <img className="size-6 shrink-0 object-contain" src="/assets/figma-menu.svg" alt="" />
          </button>
          <button
            className="-ml-2 hidden size-10 shrink-0 place-items-center rounded-lg text-[#b91c1c] hover:bg-[#fff5e0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b91c1c] md:grid"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Perluas menu' : 'Ciutkan menu'}
            aria-expanded={!collapsed}
          >
            <img className="size-7 shrink-0 object-contain" src="/assets/figma-menu.svg" alt="" />
          </button>

          {homePage && (
            <nav className="flex min-w-0 flex-1 items-center justify-start gap-2 overflow-x-auto sm:justify-center sm:gap-5 lg:gap-8" aria-label="Navigasi halaman">
              {homeNavigation.map(([label, path]) => (
                <Link key={path} className="whitespace-nowrap rounded-full px-2 py-2 text-xs text-[#b91c1c] hover:bg-[#fff5e0] sm:text-sm lg:px-7 lg:text-base" to={`/${role}/${path}`}>
                  {label}
                </Link>
              ))}
            </nav>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-3">
            <div className="relative" ref={notificationsRef}>
              <button
                type="button"
                className="relative grid size-10 place-items-center rounded-full hover:bg-[#fff5f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b91c1c]"
                aria-label={`Notifikasi${unreadCount ? `, ${unreadCount} belum dibaca` : ''}`}
                aria-expanded={notificationsOpen}
                aria-haspopup="true"
                onClick={() => {
                  const openingNotifications = !notificationsOpen;
                  setNotificationsOpen(openingNotifications);
                  if (openingNotifications) {
                    relevantNotifications.forEach((item) => {
                      markNotificationRead(item.id, notificationUserId);
                    });
                  }
                }}
              >
                <img className="size-6 object-contain" src="/assets/figma-notification.svg" alt="" />
                {unreadCount > 0 && <span className="absolute right-1 top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-[#b91c1c] px-1 text-[10px] font-semibold leading-none text-white">{unreadCount}</span>}
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-xl border border-[#eee] bg-white shadow-[0_8px_28px_#0002]" role="region" aria-label="Notifikasi pengajuan izin">
                  <div className="border-b border-[#eee] px-4 py-3 text-sm font-semibold text-[#292929]">Notifikasi</div>
                  <div className="max-h-[360px] overflow-y-auto overscroll-contain">
                  {userNotifications.length ? userNotifications.map((item) => {
                    const isRead = Boolean(item.readBy?.includes(notificationUserId));
                    return (
                      <button key={item.id} type="button" onClick={() => { markNotificationRead(item.id, notificationUserId); setNotificationsOpen(false); navigate(getNotificationPath(item)); }} className={`flex h-[120px] min-h-[120px] w-full shrink-0 gap-3 overflow-hidden border-b border-[#f1f1f1] px-4 py-3 text-left last:border-0 hover:bg-[#fff8f8] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#b91c1c] ${isRead ? 'bg-white' : 'bg-[#fff8f8]'}`}>
                        <img className="mt-0.5 size-5 shrink-0 object-contain" src="/assets/figma-notification.svg" alt="" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold text-[#333]">{item.title}</span>
                              <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${isRead ? 'bg-[#f1f1f1] text-[#666]' : 'bg-[#fff0d9] text-[#925b00]'}`}>
                                {isRead ? 'Sudah dibaca' : 'Belum dibaca'}
                              </span>
                            </span>
                            <time className="shrink-0 text-[11px] text-[#888]">{new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(item.createdAt))}</time>
                          </span>
                          <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-[#666]">{item.message}</span>
                        </span>
                      </button>
                    );
                  }) : <p className="px-4 py-5 text-sm text-[#777]">Belum ada notifikasi.</p>}
                  </div>
                </div>
              )}
            </div>
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                className="grid rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#b91c1c]"
                aria-label="Buka menu profil"
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                onClick={() => setProfileMenuOpen((value) => !value)}
              >
                <Avatar user={user} size="home" />
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-[min(210px,calc(100vw-20px))] rounded-[12px] bg-white px-4 py-4 shadow-[0_8px_22px_#0002]" role="menu" aria-label="Menu profil">
                  <div className="mb-6 flex items-center gap-2.5">
                    <Avatar user={user} size="menu" />
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold leading-tight tracking-tight text-[#c91f1f]">{user.name}</p>
                      <p className="truncate text-[11px] leading-tight text-[#737980]">{user.position || user.role}</p>
                    </div>
                  </div>
                  <Link
                    className="flex min-h-[32px] items-center gap-2 rounded-[4px] px-2 text-[13px] font-normal text-[#c91f1f] hover:bg-[#fff5f5] focus-visible:outline-2 focus-visible:outline-[#b91c1c]"
                    to={`/${getRolePath(user.role)}/profile`}
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                  >
                    <img className="size-3 object-contain [filter:brightness(0)_saturate(100%)_invert(13%)_sepia(99%)_saturate(4783%)_hue-rotate(356deg)_brightness(78%)_contrast(115%)]" src="/assets/figma-profile.svg" alt="" />
                    <span>Profil</span>
                  </Link>
                  <button
                    className="flex min-h-[32px] w-full items-center gap-2 rounded-[4px] px-2 text-left text-[13px] font-normal text-[#c91f1f] hover:bg-[#fff5f5] focus-visible:outline-2 focus-visible:outline-[#b91c1c]"
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      logout();
                      navigate('/login');
                    }}
                  >
                    <img className="size-3 object-contain [filter:brightness(0)_saturate(100%)_invert(13%)_sepia(99%)_saturate(4783%)_hue-rotate(356deg)_brightness(78%)_contrast(115%)]" src="/assets/figma-logout.svg" alt="" />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className={`${contentHorizontalPadding} ${homePage ? 'py-6 lg:pb-8 lg:pt-6' : 'pb-8 pt-4 sm:pb-9 sm:pt-5 lg:pt-0'} min-w-0`}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
