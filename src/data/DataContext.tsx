import { createContext, useEffect, useState } from 'react';
export const DataContext = createContext<any>(null);

const readSavedNotifications = () => {
  try {
    const value = JSON.parse(localStorage.getItem('amn-notifications'));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

import {
  attendance as initialAttendance,
  employees as initialEmployees,
  permits as initialPermits,
  users as initialUsers,
} from './mockData';
import { normalizeOrganizationRecord } from './organization';

/**
 * Context utama untuk menyimpan dan mengelola data aplikasi.
 *
 * Data yang dikelola meliputi:
 * - Data pegawai
 * - Data absensi
 * - Data perizinan
 * - Data pengguna sistem
 */
const readSavedUsers = () => {
  try {
    const savedUsers = JSON.parse(localStorage.getItem('amn-users'));
    if (!Array.isArray(savedUsers)) return initialUsers;

    const savedById = new Map(savedUsers.map((user) => [user.id, user]));
    const usedEmails = new Set();
    const baselineEmails = new Set(
      initialUsers.map((user) => String(user.email).toLocaleLowerCase('id-ID'))
    );

    return initialUsers.map((initialUser) => {
      const savedUser = savedById.get(initialUser.id);
      const mergedUser = savedUser
        ? { ...initialUser, ...savedUser }
        : initialUser;
      if (initialUser.id === 'fig-01' && mergedUser.avatar === '/assets/avatar-karyawan.png') {
        mergedUser.avatar = initialUser.avatar;
      }
      const normalizedEmail = String(mergedUser.email || '').toLocaleLowerCase('id-ID');
      const baselineEmail = String(initialUser.email).toLocaleLowerCase('id-ID');
      const emailBelongsToAnotherAccount = normalizedEmail !== baselineEmail
        && baselineEmails.has(normalizedEmail);

      if (normalizedEmail && !emailBelongsToAnotherAccount && !usedEmails.has(normalizedEmail)) {
        usedEmails.add(normalizedEmail);
        return normalizeOrganizationRecord(mergedUser);
      }

      usedEmails.add(baselineEmail);
      return normalizeOrganizationRecord({ ...mergedUser, email: initialUser.email });
    });
  } catch {
    return initialUsers;
  }
};

const readSavedPermits = () => {
  try {
    const savedPermits = JSON.parse(localStorage.getItem('amn-permits'));
    const permits = Array.isArray(savedPermits) ? savedPermits : initialPermits;
    return permits.map((permit) => normalizeOrganizationRecord(permit));
  } catch {
    return initialPermits.map((permit) => normalizeOrganizationRecord(permit));
  }
};

/**
 * Provider untuk menyediakan data dan fungsi pengelolaan data
 * kepada seluruh komponen yang berada di dalam DataProvider.
 *
 * Data saat ini masih menggunakan mockData sebagai sumber awal.
 */
export function DataProvider({ children }) {
  const [notifications, setNotifications] = useState(readSavedNotifications);
  const addNotification = (notification) => {
    const item = { ...notification, readBy: [], id: `NT-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, createdAt: Date.now() };
    setNotifications((current) => {
      const next = [item, ...current].slice(0, 100);
      try { localStorage.setItem('amn-notifications', JSON.stringify(next)); } catch { /* Keep the current tab usable when storage is unavailable. */ }
      return next;
    });
  };
  const markNotificationRead = (id, userId) => {
    setNotifications((current) => {
      const next = current.map((item) => item.id === id
        ? { ...item, readBy: [...new Set([...(item.readBy || []), userId])] }
        : item);
      try { localStorage.setItem('amn-notifications', JSON.stringify(next)); } catch { /* Keep the current tab usable when storage is unavailable. */ }
      return next;
    });
  };

  useEffect(() => {
    const syncNotifications = (event) => {
      if (event.key !== 'amn-notifications' || !event.newValue) return;
      try {
        const saved = JSON.parse(event.newValue);
        if (Array.isArray(saved)) setNotifications(saved);
      } catch { /* Ignore invalid data from another tab. */ }
    };
    window.addEventListener('storage', syncNotifications);
    return () => window.removeEventListener('storage', syncNotifications);
  }, []);
  // Menyimpan data pengguna yang memiliki akses ke sistem.
  const [users, setUsers] = useState(readSavedUsers);

  const resolveEmployeeName = (name) => {
    const originalUser = initialUsers.find((user) => user.name === name);
    return users.find((user) => user.id === originalUser?.id)?.name || name;
  };

  // Menyimpan data pegawai.
  const [employees, setEmployees] = useState(() =>
    initialEmployees.map((employee) => {
      const savedUser = users.find((user) => user.id === employee.id);
      return normalizeOrganizationRecord(savedUser
        ? { ...employee, ...savedUser }
        : employee);
    })
  );

  // Menyimpan data absensi pegawai.
  const [attendance, setAttendance] = useState(() =>
    initialAttendance.map((item) => ({
      ...item,
      employee: resolveEmployeeName(item.employee),
    }))
  );

  // Menyimpan data pengajuan perizinan.
  const [permits, setPermits] = useState(() =>
    readSavedPermits().map((item) => ({
      ...item,
      employee: resolveEmployeeName(item.employee),
    }))
  );
  const commitPermits = (update) => {
    setPermits((current) => {
      const next = update(current);
      localStorage.setItem('amn-permits', JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    const syncPermitsFromOtherTabs = (event) => {
      if (event.key !== 'amn-permits' || !event.newValue) return;
      try {
        const savedPermits = JSON.parse(event.newValue);
        if (Array.isArray(savedPermits)) {
          setPermits(savedPermits.map((item) => normalizeOrganizationRecord({
            ...item,
            employee: users.find((user) => user.id === initialUsers.find((initialUser) => initialUser.name === item.employee)?.id)?.name || item.employee,
          })));
        }
      } catch {
        // Ignore invalid data from another browser tab.
      }
    };

    window.addEventListener('storage', syncPermitsFromOtherTabs);
    return () => window.removeEventListener('storage', syncPermitsFromOtherTabs);
  }, [employees, users]);
  const commitUsers = (update) => {
    setUsers((current) => {
      const next = update(current);
      localStorage.setItem('amn-users', JSON.stringify(next));
      return next;
    });
  };

  /**
   * Menambahkan data pegawai baru.
   *
   * Sistem secara otomatis membuat:
   * - ID pegawai
   * - Nomor pegawai
   * - Status awal "Aktif"
   * - Data keluarga kosong
   */
  const addEmployee = (employee) => {
    setEmployees((current) => [
      {
        ...employee,
        id: `u${Date.now()}`,
        employeeNo: `AMN-${Date.now().toString().slice(-6)}`,
        status: 'Aktif',
        family: [],
      },
      ...current,
    ]);
  };

  /**
   * Menambahkan data absensi baru.
   *
   * ID absensi dibuat secara otomatis berdasarkan waktu saat data
   * ditambahkan.
   */
  const addAttendance = (attendanceData) => {
    setAttendance((current) => [
      {
        ...attendanceData,
        id: `A-${Date.now()}`,
      },
      ...current,
    ]);
  };

  /**
   * Memperbarui data absensi berdasarkan ID.
   *
   * Parameter:
   * - id: ID data absensi yang akan diperbarui
   * - changes: perubahan data yang ingin diterapkan
   */
  const updateAttendance = (id, changes) => {
    setAttendance((current) =>
      current.map((attendanceItem) =>
        attendanceItem.id === id
          ? { ...attendanceItem, ...changes }
          : attendanceItem
      )
    );
  };

  /** Menghapus data absensi berdasarkan ID. */
  const removeAttendance = (id) => {
    setAttendance((current) =>
      current.filter((attendanceItem) => attendanceItem.id !== id)
    );
  };

  /**
   * Menambahkan pengajuan perizinan baru.
   *
   * Status awal setiap pengajuan secara otomatis diatur menjadi
   * "Menunggu".
   */
  const addPermit = (permit) => {
    const submittedAt = new Date();
    const submittedDate = `${String(submittedAt.getDate()).padStart(2, '0')}/${String(submittedAt.getMonth() + 1).padStart(2, '0')}/${submittedAt.getFullYear()}`;
    const id = `IZ-${Date.now().toString().slice(-4)}`;

    commitPermits((current) => [
      {
        ...permit,
        id,
        submittedAt: submittedDate,
        status: 'Menunggu',
        approvalStage: 'reviewer',
      },
      ...current,
    ]);
    return id;
  };

  /**
   * Memperbarui data perizinan berdasarkan ID.
   *
   * Fungsi ini dapat digunakan untuk mengubah informasi pengajuan
   * tanpa mengganti seluruh data perizinan.
   */
  const updatePermit = (id, changes) => {
    commitPermits((current) =>
      current.map((permitItem) =>
        permitItem.id === id
          ? { ...permitItem, ...changes }
          : permitItem
      )
    );
  };

  /** Menghapus pengajuan perizinan dari data mock aktif. */
  const removePermit = (id) => {
    commitPermits((current) => current.filter((permitItem) => permitItem.id !== id));
  };

  /**
   * Mengubah status pengajuan perizinan.
   *
   * Digunakan untuk proses persetujuan atau penolakan pengajuan
   * perizinan oleh pihak yang memiliki hak akses.
   */
  const decidePermit = (id, status) => {
    commitPermits((current) =>
      current.map((permitItem) =>
        permitItem.id === id
          ? { ...permitItem, status }
          : permitItem
      )
    );
  };

  /**
   * Menambahkan pengguna baru ke dalam sistem.
   *
   * ID pengguna dibuat secara otomatis.
   */
  const addUser = (user) => {
    const newUser = {
      ...user,
      id: `u${Date.now()}`,
    };
    commitUsers((current) => [
      {
        ...newUser,
      },
      ...current,
    ]);
  };

  /**
   * Memperbarui data pengguna berdasarkan ID.
   *
   * Dapat digunakan untuk mengubah informasi pengguna,
   * termasuk nama, email, role, atau data lainnya.
   */
  const updateUser = (id, changes) => {
    const currentUser = users.find((user) => user.id === id);

    commitUsers((current) =>
      current.map((userItem) =>
        userItem.id === id
          ? { ...userItem, ...changes }
          : userItem
      )
    );

    setEmployees((current) =>
      current.map((employeeItem) =>
        employeeItem.id === id
          ? { ...employeeItem, ...changes }
          : employeeItem
      )
    );

    if (currentUser && changes.name && currentUser.name !== changes.name) {
      setAttendance((current) =>
        current.map((item) =>
          item.employee === currentUser.name
            ? { ...item, employee: changes.name }
            : item
        )
      );
      commitPermits((current) =>
        current.map((item) =>
          item.employee === currentUser.name
            ? { ...item, employee: changes.name }
            : item
        )
      );
    }
  };

  /**
   * Menghapus pengguna berdasarkan ID.
   */
  const removeUser = (id) => {
    commitUsers((current) =>
      current.filter((userItem) => userItem.id !== id)
    );
  };

  /**
   * Memperbarui data pegawai berdasarkan ID.
   *
   * Perubahan hanya diterapkan pada pegawai yang memiliki
   * ID yang sesuai.
   */
  const updateEmployee = (id, changes) => {
    setEmployees((current) =>
      current.map((employeeItem) =>
        employeeItem.id === id
          ? { ...employeeItem, ...changes }
          : employeeItem
      )
    );
  };

  /** Menghapus data karyawan berdasarkan ID. */
  const removeEmployee = (id) => {
    setEmployees((current) =>
      current.filter((employeeItem) => employeeItem.id !== id)
    );
  };

  /**
   * Menyediakan seluruh data dan fungsi pengelolaan data
   * kepada komponen yang menggunakan DataContext.
   */
  return (
    <DataContext.Provider
      value={{
        employees,
        attendance,
        permits,
        notifications,
        addNotification,
        markNotificationRead,
        users,
        addEmployee,
        addAttendance,
        updateAttendance,
        removeAttendance,
        addPermit,
        updatePermit,
        decidePermit,
        removePermit,
        addUser,
        updateUser,
        removeUser,
        updateEmployee,
        removeEmployee,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

/**
 * Hook untuk mengakses data dan fungsi yang tersedia
 * melalui DataContext.
 */
