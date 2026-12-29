import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { getRolePath } from '../utils/roles';

export function PermitNotifications() {
  const { user } = useAuth();
  const { notifications, permits, markNotificationRead } = useData();
  const navigate = useNavigate();
  const [active, setActive] = useState(null);
  const seen = useRef(new Set());
  const initialized = useRef(false);
  const currentUser = useRef(null);

  useEffect(() => {
    if (!user) return;
    const relevant = notifications.filter((item) =>
      item.recipientName === user.name || item.recipientRoles?.includes(user.role)
    );
    if (!initialized.current || currentUser.current !== user.name) {
      relevant.forEach((item) => seen.current.add(item.id));
      initialized.current = true;
      currentUser.current = user.name;
      return;
    }
    const unseen = relevant.find((item) => !seen.current.has(item.id));
    relevant.forEach((item) => seen.current.add(item.id));
    if (!unseen) return;
    setActive(unseen);
    const timeout = window.setTimeout(() => setActive(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [notifications, user]);

  if (!active) return null;
  const permitId = active.permitId || permits.find((permit) =>
    (active.message?.includes(permit.employee) || permit.employee === active.recipientName)
      && active.message?.includes(permit.type)
  )?.id;
  const notificationUserId = String(user?.id || user?.email || user?.name || '');
  const notificationPath = permitId
    ? `/${getRolePath(user?.role)}/permits/${permitId}`
    : `/${getRolePath(user?.role)}/permits`;
  return (
    <div className="fixed left-1/2 top-4 z-[100] w-[min(420px,calc(100vw-24px))] -translate-x-1/2" role="status" aria-live="polite">
      <div className="flex items-start gap-3 rounded-xl border border-[#f0d5d5] bg-white p-4 shadow-[0_8px_28px_#0002]">
        <button type="button" className="flex min-w-0 flex-1 cursor-pointer gap-3 text-left" onClick={() => { markNotificationRead(active.id, notificationUserId); setActive(null); navigate(notificationPath); }} aria-label={`${active.title}. Buka ${active.recipientName === user?.name ? 'pengajuan' : 'approval'}`}>
          <img className="mt-0.5 size-5 shrink-0 object-contain" src="/assets/figma-alert.svg" alt="" />
          <span className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold text-[#292929]">{active.title}</p>
            <time className="shrink-0 text-[11px] text-[#888]">{new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(active.createdAt))}</time>
          </div>
          <p className="mt-1 text-sm text-[#626262]">{active.message}</p>
          <span className="mt-2 inline-block text-sm font-semibold text-[#b91c1c] hover:underline">{active.recipientName === user?.name ? 'Lihat pengajuan' : 'Buka approval'}</span>
          </span>
        </button>
        <button type="button" aria-label="Tutup notifikasi" className="rounded px-1 text-lg leading-none text-[#777] hover:bg-[#f5f5f5]" onClick={() => setActive(null)}>×</button>
      </div>
    </div>
  );
}
