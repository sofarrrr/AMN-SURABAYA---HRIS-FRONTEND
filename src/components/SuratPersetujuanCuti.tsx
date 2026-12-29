import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { useData } from '../hooks/useData';
import { isDirectorRole } from '../utils/roles';

type SuratPersetujuanCutiProps = {
  employee: string;
  position: string;
  division: string;
  type: string;
  days: number;
  from: string;
  to: string;
  reason: string;
  directorName: string;
  onClose: () => void;
};

const toInputDate = (value: string) => {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
};

const formatDate = (value: string) => {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(date);
};

const todayInputDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export function SuratPersetujuanCuti({ employee, position, division, type, days: requestedDays, from, to, reason, directorName, onClose }: SuratPersetujuanCutiProps) {
  const { employees, users } = useData();
  const initialEmployee = employees.find((item) => item.name === employee);
  const executive = users.find((item) => isDirectorRole(item.role) && /direktur\s+eksekutif/i.test(item.position || ''))
    || users.find((item) => isDirectorRole(item.role));
  const signerName = executive?.name || directorName;
  const isPregnancyOrMarriageLeave = type === 'Cuti Hamil' || type === 'Cuti Nikah';
  const initialValues = {
    employee: initialEmployee?.name || employee,
    position: initialEmployee?.position || position,
    division: initialEmployee?.division || division,
    from: toInputDate(from),
    to: toInputDate(to),
    reason,
    letterNumber: `DUMMY/001/AMN/HRIS/${todayInputDate().slice(0, 4)}`,
    letterDate: todayInputDate(),
    signer: signerName,
  };
  const [values, setValues] = useState(initialValues);
  const [signatureQr, setSignatureQr] = useState('');
  useEffect(() => {
    let isCurrent = true;
    const payload = `DUMMY - PROTOTIPE HRIS AMN - Nomor surat: ${values.letterNumber} - Bukan tanda tangan atau verifikasi resmi.`;
    QRCode.toDataURL(payload, { width: 160, margin: 1, errorCorrectionLevel: 'M' })
      .then((dataUrl) => {
        if (isCurrent) setSignatureQr(dataUrl);
      })
      .catch(() => {
        if (isCurrent) setSignatureQr('');
      });
    return () => { isCurrent = false; };
  }, [values.letterNumber]);
  const calendarDays = useMemo(() => {
    if (!values.from || !values.to) return 0;
    const start = new Date(`${values.from}T00:00:00`);
    const end = new Date(`${values.to}T00:00:00`);
    const difference = Math.round((end.getTime() - start.getTime()) / 86_400_000);
    return difference >= 0 ? difference + 1 : 0;
  }, [values.from, values.to]);
  const days = requestedDays || calendarDays;
  const update = (field: keyof typeof initialValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
  };

  return (
    <div className="leave-letter-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="leave-letter-dialog" role="dialog" aria-modal="true" aria-labelledby="leave-letter-title">
        <header className="leave-letter-toolbar">
          <h2 id="leave-letter-title">Surat Keputusan Perizinan</h2>
          <button type="button" className="leave-letter-close" onClick={onClose} aria-label="Tutup">×</button>
        </header>
        <div className="leave-letter-workspace">
          <form className="leave-letter-fields" onSubmit={(event) => {
            event.preventDefault();
            if (!values.employee) return;
            if (!values.signer) return;
            setValues((current) => ({ ...current, letterDate: todayInputDate() }));
            const previousTitle = document.title;
            document.title = `${type} - ${values.employee}`.replace(/[\\/:*?"<>|]/g, '-');
            window.addEventListener('afterprint', () => {
              document.title = previousTitle;
            }, { once: true });
            window.setTimeout(() => window.print(), 0);
          }}>
            <label>Nama lengkap pegawai<input required readOnly value={values.employee} /></label>
            <div className="leave-letter-field-row">
              <label>Jabatan<input required readOnly value={values.position} placeholder="Otomatis dari data pegawai" /></label>
              <label>Divisi<input required readOnly value={values.division} placeholder="Otomatis dari data pegawai" /></label>
            </div>
            <div className="leave-letter-field-row">
              <label>Tanggal mulai<input required type="date" value={values.from} readOnly /></label>
              <label>Tanggal selesai<input required type="date" min={values.from} value={values.to} readOnly /></label>
            </div>
            <label>Jumlah hari<input value={`${days} hari`} readOnly /></label>
            <label>Alasan<textarea required rows={3} value={values.reason} readOnly /></label>
            <label>Nomor surat<input required value={values.letterNumber} onChange={(event) => update('letterNumber', event.target.value)} placeholder="Isi nomor surat" /></label>
            <label>Tanggal surat<input required type="date" value={values.letterDate} readOnly /></label>
            <label>Direktur Eksekutif<input required value={values.signer} readOnly /></label>
            <div className="leave-letter-actions">
              <button type="button" className="leave-letter-secondary" onClick={() => {
                setValues({ ...initialValues, letterDate: todayInputDate() });
              }}>Reset</button>
              <button type="submit" className="leave-letter-primary">Cetak</button>
            </div>
          </form>

          <article className="leave-letter-paper" id="leave-letter-paper" aria-label="Preview surat">
            <div className="leave-letter-letterhead">
              <img src="/assets/logo-amn.png" alt="Logo AMN" />
              <div className="leave-letter-organization"><strong>ASRAMA MAHASISWA NUSANTARA</strong><b>SURABAYA</b></div>
              <div className="leave-letter-contact">
                <strong>HRIS AMN SURABAYA</strong>
                <span>Alamat: MP7P+WPM, Siwalankerto, Kec. Wonocolo, Surabaya, Jawa Timur 60236</span>
                <span>Telepon: 0813-4335-8318</span>
                <span>Tanggal cetak: {formatDate(todayInputDate())}</span>
              </div>
            </div>
            <h3>{isPregnancyOrMarriageLeave ? `SURAT PERIZINAN ${type.toUpperCase()}` : 'SURAT KEPUTUSAN PERIZINAN PEGAWAI'}</h3>
            <div className="leave-letter-number">Nomor: {values.letterNumber || '................................'}</div>
            <p>Yang bertanda tangan di bawah ini, Direktur Eksekutif Asrama Mahasiswa Nusantara Surabaya:</p>
            <dl className="leave-letter-identity">
              <dt>Nama</dt><dd>{values.signer || '................................'}</dd>
              <dt>Jabatan</dt><dd>Direktur Eksekutif</dd>
            </dl>
            <p>{isPregnancyOrMarriageLeave
              ? `Dengan ini memberikan izin ${type.toLowerCase()} kepada pegawai berikut:`
              : `Dengan ini memberikan keputusan atas pengajuan ${type} kepada pegawai berikut:`}</p>
            <dl className="leave-letter-identity">
              <dt>Nama</dt><dd>{values.employee || '................................'}</dd>
              <dt>Jabatan</dt><dd>{values.position || '................................'}</dd>
              <dt>Divisi</dt><dd>{values.division || '................................'}</dd>
              <dt>Periode perizinan</dt><dd>{formatDate(values.from)} s.d. {formatDate(values.to)}</dd>
              <dt>Jenis perizinan</dt><dd>{type}</dd>
              <dt>Jumlah</dt><dd>{days} hari</dd>
              <dt>Alasan</dt><dd>{values.reason || '................................'}</dd>
            </dl>
            <p>Demikian surat persetujuan ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
            {isPregnancyOrMarriageLeave && (
              <div className="leave-letter-copy">
                <strong>Tembusan:</strong>
                <span>Universitas Pembangunan Nasional “Veteran” Jawa Timur</span>
              </div>
            )}
            <div className="leave-letter-signature">
              <span>Surabaya, {formatDate(values.letterDate)}</span>
              <strong>Direktur Eksekutif</strong>
              <div className="leave-letter-signature-qr" aria-label="QR tanda tangan elektronik dummy">
                {signatureQr && <img src={signatureQr} alt="QR dummy prototipe, bukan verifikasi resmi" />}
                <small>QR TTD ELEKTRONIK DUMMY</small>
              </div>
              <strong className="leave-letter-signer-name">{values.signer || '................................'}</strong>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
