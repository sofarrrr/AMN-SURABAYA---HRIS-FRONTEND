export const DEPARTMENTS = [
  'Pengelola Harian',
  'Administrasi',
  'Pengasuh',
  'Tim Klinik',
  'Pengemudi',
] as const;

export const EMPLOYEE_POSITIONS = [
  'Direktur Utama',
  'Sekretaris',
  'Manajer Kepengasuhan',
  'Manajer Pembinaan dan Kompetensi Umum',
  'Pengasuh',
  'Administrasi Perpustakaan',
  'Administrasi Keuangan',
  'Karyawan',
  'Staf Klinik',
  'Pengemudi',
] as const;

type OrganizationRecord = {
  division?: string;
  position?: string;
};

export function normalizeOrganizationRecord<T extends OrganizationRecord>(record: T): T {
  if (record.division === 'Kepengasuhan' || record.division === 'Pengasuh') {
    return { ...record, division: 'Pengasuh' };
  }
  if (record.division === 'Administrasi') {
    return record;
  }
  if (record.division === 'Tata Usaha dan Keuangan' || record.division === 'Perpustakaan dan Komunikasi') {
    return { ...record, division: 'Administrasi' };
  }
  if (record.division === 'Pengelola' || record.division === 'Direksi') {
    return {
      ...record,
      division: 'Pengelola Harian',
      ...(record.position === 'Direktur' ? { position: 'Direktur Utama' } : {}),
    };
  }
  if (record.division === 'Pengelola Harian' && record.position === 'Direktur') {
    return { ...record, position: 'Direktur Utama' };
  }
  if (record.division === 'Operasional') {
    return record.position === 'Manajer'
      ? { ...record, division: 'Pengelola Harian' }
      : { ...record, division: 'Pengemudi', position: 'Pengemudi' };
  }
  if (record.division === 'Pengemudi') {
    return { ...record, division: 'Pengemudi', position: 'Pengemudi' };
  }
  if (record.division === 'Urusan Klinik' || record.division === 'Staf Klinik') {
    return { ...record, division: 'Tim Klinik' };
  }
  if (record.division === 'Sarana dan Prasarana') {
    return { ...record, division: 'Pengemudi' };
  }
  if (record.division === 'Mentor Organis' || record.division === 'Mentor Non-Organik') {
    return { ...record, division: 'Pengasuh' };
  }
  if (record.division === 'Urusan Pembinaan, Kompetensi, Kemahasiswaan dan Alumni' || record.division === 'Laboratorium') {
    return { ...record, division: 'Pengelola Harian' };
  }
  return record;
}
