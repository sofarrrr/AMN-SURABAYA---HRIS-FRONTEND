import { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as pdfjs from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';

import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { Badge, Button, DataKaryawanBreadcrumb, DataKaryawanSearchBar, PageTitle, Pagination, Table } from '../components/UI';
import { AttendanceDatePicker } from '../components/AttendanceComponents';
import { SuratPersetujuanCuti } from '../components/SuratPersetujuanCuti';
import { isDirectorRole } from '../utils/roles';
import { DEPARTMENTS } from '../data/organization';

const toInputDate = (value) => {
  if (!value) return '';

  const match = String(value).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
};

const currentDate = new Date();
const currentCalendarYear = String(currentDate.getFullYear());
const fallbackCalendarDate = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
const calendarMonthOptions = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const leaveTypesRequiringNotice = ['Cuti Tahunan', 'Cuti Hamil', 'Cuti Nikah'];

const getPermitPrintDate = () => new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date());

const getPermitPeriods = (from, to) => {
  const startMatch = toInputDate(from).match(/^(\d{4})-(\d{2})/);
  const endMatch = toInputDate(to || from).match(/^(\d{4})-(\d{2})/);
  if (!startMatch) return [];

  const startIndex = Number(startMatch[1]) * 12 + Number(startMatch[2]) - 1;
  const endIndex = endMatch
    ? Math.max(startIndex, Number(endMatch[1]) * 12 + Number(endMatch[2]) - 1)
    : startIndex;
  return Array.from({ length: endIndex - startIndex + 1 }, (_, offset) => {
    const index = startIndex + offset;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  });
};
const fromInputDate = (value) => {
  if (!value) return '';

  const [year, month, day] = value.split('-');

  return `${day}/${month}/${year}`;
};

const getPermitDayCount = (from, to) => {
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  const difference = Math.round((end.getTime() - start.getTime()) / 86400000);
  return Number.isFinite(difference) && difference >= 0 ? difference + 1 : 1;
};

const getPermitDaysByYear = (from: string, to: string, weekdaysOnly = false) => {
  const start = toInputDate(from);
  const end = toInputDate(to);
  const [startYear, startMonth, startDay] = start.split('-').map(Number);
  const [endYear, endMonth, endDay] = end.split('-').map(Number);
  const daysByYear: Record<number, number> = {};
  const date = new Date(Date.UTC(startYear, startMonth - 1, startDay));
  const lastDate = Date.UTC(endYear, endMonth - 1, endDay);

  while (date.getTime() <= lastDate) {
    const year = date.getUTCFullYear();
    const weekday = date.getUTCDay();
    if (!weekdaysOnly || (weekday !== 0 && weekday !== 6)) {
      daysByYear[year] = (daysByYear[year] || 0) + 1;
    }
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return daysByYear;
};

const isWeekendDate = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 || weekday === 6;
};

const getAnnualLeaveDaysByYear = (from: string, to: string) => getPermitDaysByYear(from, to, true);

const getAnnualLeaveDayCount = (from: string, to: string) =>
  Object.values(getAnnualLeaveDaysByYear(from, to)).reduce((total, days) => total + days, 0);

const getDateAfterWorkingDays = (from: string, workingDays: number) => {
  if (workingDays <= 0) return addDaysToDate(from, -1);
  const [year, month, day] = from.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  let remaining = workingDays;
  while (remaining > 0) {
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) remaining -= 1;
    if (remaining > 0) date.setUTCDate(date.getUTCDate() + 1);
  }
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
};

const isWithinCalendarMonths = (from: string, to: string, months: number) => {
  return to <= getMaximumCalendarMonthsEndDate(from, months);
};

const getMaximumCalendarMonthsEndDate = (from: string, months: number) => {
  const [year, month, day] = from.split('-').map(Number);
  const targetMonthIndex = year * 12 + month - 1 + months;
  const targetYear = Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const maximumEndDate = new Date(targetYear, targetMonth, Math.min(day, lastDayOfTargetMonth));
  maximumEndDate.setDate(maximumEndDate.getDate() - 1);
  return `${maximumEndDate.getFullYear()}-${String(maximumEndDate.getMonth() + 1).padStart(2, '0')}-${String(maximumEndDate.getDate()).padStart(2, '0')}`;
};

const addDaysToDate = (value: string, days: number) => {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
};

const getAnnualUsedDaysByYear = (permits, employeeName: string, excludedPermitId?: string) => {
  const usedDaysByYear: Record<number, number> = {};
  permits
    .filter((permit) => permit.type === 'Cuti Tahunan'
      && permit.employee === employeeName
      && permit.id !== excludedPermitId
      && permit.status !== 'Ditolak')
    .forEach((permit) => {
      Object.entries(getAnnualLeaveDaysByYear(permit.from, permit.to)).forEach(([year, days]) => {
        usedDaysByYear[Number(year)] = (usedDaysByYear[Number(year)] || 0) + days;
      });
    });
  return usedDaysByYear;
};

const getMaximumPermitEndDate = (type: string, from: string, permits, employeeName: string, excludedPermitId?: string) => {
  if (!from) return undefined;
  if (type === 'Izin') return addDaysToDate(from, 1);
  if (type === 'Cuti Nikah') return addDaysToDate(from, 2);
  if (type === 'Cuti Hamil') return getMaximumCalendarMonthsEndDate(from, 3);
  if (type === 'Cuti Tahunan') {
    const year = Number(from.slice(0, 4));
    const usedDays = getAnnualUsedDaysByYear(permits, employeeName, excludedPermitId)[year] || 0;
    const remainingDays = Math.max(0, 12 - usedDays);
    return getDateAfterWorkingDays(from, remainingDays);
  }
  return undefined;
};

const meetsPermitNoticePeriod = (fromValue: string) => {
  const [year, month, day] = fromValue.split('-').map(Number);
  const earliestPermitDate = new Date(year, month - 1, day - 7);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return earliestPermitDate >= today;
};

const getMinimumNoticeDate = () => {
  const earliestPermitDate = new Date();
  earliestPermitDate.setHours(0, 0, 0, 0);
  earliestPermitDate.setDate(earliestPermitDate.getDate() + 7);
  return `${earliestPermitDate.getFullYear()}-${String(earliestPermitDate.getMonth() + 1).padStart(2, '0')}-${String(earliestPermitDate.getDate()).padStart(2, '0')}`;
};

const getTodayDate = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
};

const getTomorrowDate = () => addDaysToDate(getTodayDate(), 1);

const shiftPermitDate = (value, offset) => {
  const [day, month, year] = String(value || '').split('/').map(Number);
  if (!day || !month || !year) return value || '—';

  const date = new Date(year, month - 1, day + offset);
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
};

const getPermitApprovalStage = (permit) =>
  permit.approvalStage || (permit.status === 'Menunggu' ? 'reviewer' : 'completed');

const hasReviewerApproval = (permit) => permit.reviewerStatus === 'Disetujui'
  || getPermitApprovalStage(permit) === 'director'
  || (getPermitApprovalStage(permit) === 'completed' && permit.status === 'Disetujui');

const getPermitStatusForRole = (permit, role) => {
  const isInitialReviewer = role === 'Manajer' || role === 'Sekretaris';
  if (isInitialReviewer && getPermitApprovalStage(permit) === 'director' && hasReviewerApproval(permit)) {
    return 'Disetujui';
  }
  return permit.status;
};

export default function Perizinan({ backgroundView = false }: { backgroundView?: boolean }) {
  const { role, permitId } = useParams();
  const { user } = useAuth();

  const {
    employees,
    permits,
    addPermit,
    removePermit,
    updatePermit,
    addNotification,
  } = useData();

  const location = useLocation();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [month, setMonth] = useState('all');
  const [pickerYear, setPickerYear] = useState('');
  const [draftYear, setDraftYear] = useState(currentCalendarYear);
  const [draftMonth, setDraftMonth] = useState('all');
  const [openPicker, setOpenPicker] = useState<'month' | 'year' | null>(null);
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; employee: string } | null>(null);
  const [deleteSucceeded, setDeleteSucceeded] = useState(false);
  const [addSucceeded, setAddSucceeded] = useState(false);
  const [editSucceeded, setEditSucceeded] = useState(false);
  const [approvalPhase, setApprovalPhase] = useState<'closing' | 'success' | null>(null);
  const [approvalSuccessMessage, setApprovalSuccessMessage] = useState('');
  const [attachmentNotice, setAttachmentNotice] = useState(false);
  const [selectedEmployeeName, setSelectedEmployeeName] = useState(isDirectorRole(user?.role) ? '' : user?.name || '');
  const [selectedDivision, setSelectedDivision] = useState('');
  const [selectedPermitType, setSelectedPermitType] = useState('');
  const [selectedFromDate, setSelectedFromDate] = useState('');
  const [selectedToDate, setSelectedToDate] = useState('');
  const [supportFileName, setSupportFileName] = useState('');
  const [approvalFileName, setApprovalFileName] = useState('');
  const [approvalFileData, setApprovalFileData] = useState('');
  const [leaveLetterOpen, setLeaveLetterOpen] = useState(false);
  const [dateError, setDateError] = useState('');

  const downloadDecisionDocument = async (data: string, fileName: string) => {
    const downloadOriginal = () => {
      const link = document.createElement('a');
      link.href = data;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
    };

    let pageCanvas: HTMLCanvasElement;
    if (data.startsWith('data:image/')) {
      const image = new Image();
      image.src = data;
      await image.decode();
      pageCanvas = document.createElement('canvas');
      pageCanvas.width = image.naturalWidth;
      pageCanvas.height = image.naturalHeight;
      pageCanvas.getContext('2d')?.drawImage(image, 0, 0);
    } else {
      try {
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      const base64 = data.split(',')[1] || data;
      const binary = atob(base64);
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      const sourcePdf = await pdfjs.getDocument({ data: bytes }).promise;
      const pageCanvases: HTMLCanvasElement[] = [];
      for (let pageNumber = 1; pageNumber <= sourcePdf.numPages; pageNumber += 1) {
        const sourcePage = await sourcePdf.getPage(pageNumber);
        const viewport = sourcePage.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) continue;
        await sourcePage.render({ canvas, canvasContext: context, viewport }).promise;
        pageCanvases.push(canvas);
      }
      pageCanvas = document.createElement('canvas');
      pageCanvas.width = Math.max(...pageCanvases.map((canvas) => canvas.width));
      pageCanvas.height = pageCanvases.reduce((total, canvas) => total + canvas.height, 0);
      const context = pageCanvas.getContext('2d');
      let top = 0;
      pageCanvases.forEach((canvas) => {
        context?.drawImage(canvas, 0, top);
        top += canvas.height;
      });
      await sourcePdf.destroy();
      } catch {
        downloadOriginal();
        return;
      }
    }

    const pdf = new jsPDF({ orientation: pageCanvas.width > pageCanvas.height ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const scale = Math.min(pageWidth / pageCanvas.width, pageHeight / pageCanvas.height);
    const width = pageCanvas.width * scale;
    const height = pageCanvas.height * scale;
    pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', (pageWidth - width) / 2, (pageHeight - height) / 2, width, height);
    const convertedFile = pdf.output('blob');
    const convertedUrl = URL.createObjectURL(convertedFile);
    const link = document.createElement('a');
    link.href = convertedUrl;
    link.download = `${fileName.replace(/\.[^.]+$/, '')}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(convertedUrl), 1000);
  };

  const self = user?.role === 'Karyawan';
  const manager = user?.role === 'Manajer';
  const secretary = user?.role === 'Sekretaris';
  const initialReviewer = manager || secretary;
  const approval = !backgroundView && location.pathname.endsWith('/approval');
  const edit = location.pathname.endsWith('/edit');
  const form = !backgroundView && (location.pathname.endsWith('/new') || edit);

  useEffect(() => {
    if (!form) return;

    const closeDatepickersOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('.permit-date-menu')) return;

      document.querySelectorAll('.permit-edit-form .permit-date-menu[open]').forEach((menu) => {
        menu.removeAttribute('open');
      });
    };

    document.addEventListener('pointerdown', closeDatepickersOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeDatepickersOnOutsideClick);
  }, [form]);

  useEffect(() => {
    if (!approval) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [approval]);

  useEffect(() => {
    if (!approvalPhase) return;
    const timeoutId = window.setTimeout(() => {
      navigate(`/${role}/permits/${permitId}`);
    }, 2000);
    return () => window.clearTimeout(timeoutId);
  }, [approvalPhase, navigate, permitId, role]);

  useEffect(() => {
    if (!deleteSucceeded) return;
    const timeoutId = window.setTimeout(() => setDeleteSucceeded(false), 2000);
    return () => window.clearTimeout(timeoutId);
  }, [deleteSucceeded]);

  useEffect(() => {
    if (!addSucceeded) return;
    const timeoutId = window.setTimeout(() => setAddSucceeded(false), 2000);
    return () => window.clearTimeout(timeoutId);
  }, [addSucceeded]);

  useEffect(() => {
    if (!editSucceeded) return;
    const timeoutId = window.setTimeout(() => setEditSucceeded(false), 2000);
    return () => window.clearTimeout(timeoutId);
  }, [editSucceeded]);

  const allRows = useMemo(
          () => permits.map((permit) => ({
      ...permit,
      division: permit.division || 'Administrasi',
      position: permit.position || 'Karyawan',
      type: permit.type || 'Izin',
      submittedAt: permit.submittedAt || '—',
    })),
    [permits]
  );
  const leaveSummary = useMemo(() => {
    const year = Number(currentCalendarYear);
    const annualPermits = permits.filter((permit) => permit.type === 'Cuti Tahunan'
      && permit.status !== 'Ditolak'
      && (!self || permit.employee === user?.name));
    const used = annualPermits.reduce((total, permit) =>
      total + (getAnnualLeaveDaysByYear(permit.from, permit.to)[year] || 0), 0);
    const entitlement = 12 * (self ? 1 : employees.length);
    return { entitlement, used, remaining: Math.max(0, entitlement - used) };
  }, [employees.length, permits, self, user?.name]);

  const dataYears = allRows.flatMap((permit) => getPermitPeriods(permit.submittedAt, permit.submittedAt).map((period) => Number(period.slice(0, 4))));
  const earliestYear = Math.min(Number(currentCalendarYear), ...dataYears);
  const latestYear = Math.max(Number(currentCalendarYear), ...dataYears);
  const firstPickerYear = Math.max(1900, earliestYear - 25);
  const lastPickerYear = Math.min(2100, latestYear + 25);
  const yearOptions = Array.from(
    { length: lastPickerYear - firstPickerYear + 1 },
    (_, index) => String(lastPickerYear - index),
  );
  const record = allRows.find((permit) => permit.id === permitId);
  const selectedEmployee = employees.find((employee) => employee.name === selectedEmployeeName);

  if (permitId && !record) {
    return <Navigate to={`/${role}/permits`} replace />;
  }

  if (permitId && record && self && record.employee !== user.name) {
    return <Navigate to={`/${role}/permits`} replace />;
  }

  if (permitId && record && isDirectorRole(user?.role) && !hasReviewerApproval(record)) {
    return <Navigate to={`/${role}/permits`} replace />;
  }

  const canApproveRecord = (permit) => {
    const stage = getPermitApprovalStage(permit);
    return (initialReviewer && permit.employee !== user?.name && (stage === 'reviewer' || stage === 'completed'))
      || (isDirectorRole(user?.role)
        && hasReviewerApproval(permit)
        && (stage === 'director' || stage === 'completed'));
  };

  if (manager && edit && permitId) {
    return <Navigate to={`/${role}/permits/${permitId}`} replace />;
  }

  const visibleRows = allRows.filter(
    (permit) =>
      (!self || permit.employee === user.name) &&
      (!isDirectorRole(user?.role) || hasReviewerApproval(permit)) &&
      (month === 'all' || getPermitPeriods(permit.submittedAt, permit.submittedAt).includes(month)) &&
      `${permit.employee} ${permit.division} ${permit.type}`
        .toLowerCase()
        .includes(query.toLowerCase())
  );
  const rowsPerPage = 7;
  const totalPages = Math.max(1, Math.ceil(visibleRows.length / rowsPerPage));
  const activePage = Math.min(page, totalPages);
        const pagedRows = visibleRows.slice(
    (activePage - 1) * rowsPerPage,
    activePage * rowsPerPage
  );

  const handleExportExcel = async () => {
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Perizinan');
    worksheet.columns = [
      { header: 'No', key: 'number', width: 9 },
      { header: 'Nama Karyawan', key: 'employee', width: 28 },
      { header: 'Divisi', key: 'division', width: 22 },
      { header: 'Jenis Perizinan', key: 'type', width: 22 },
      { header: 'Tanggal Pengajuan', key: 'submittedAt', width: 18 },
      { header: 'Awal Perizinan', key: 'from', width: 16 },
      { header: 'Akhir Perizinan', key: 'to', width: 16 },
      { header: 'Status', key: 'status', width: 16 },
      { header: 'Keterangan', key: 'reason', width: 40 },
    ];
    visibleRows.forEach((permit, index) => worksheet.addRow({
      number: String(index + 1).padStart(2, '0'),
      employee: permit.employee, division: permit.division, type: permit.type,
      submittedAt: permit.submittedAt || '—',
      from: permit.from, to: permit.to, status: permit.status, reason: permit.reason,
    }));
    worksheet.views = [{ state: 'frozen', ySplit: 1 }];
    worksheet.autoFilter = 'A1:I1';
    worksheet.getRow(1).height = 28;
    worksheet.getRow(1).eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB91C1C' } };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle' };
    });
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      row.height = row.number === 1 ? 28 : 24;
      row.eachCell((cell) => { cell.alignment = { ...cell.alignment, vertical: 'middle' }; });
    });
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'perizinan.xlsx';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const handleExportPdf = () => {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const printedAt = getPermitPrintDate();
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageMargin = 12;
    const metaX = pageWidth - pageMargin - 76;
    const metaWidth = pageWidth - pageMargin - metaX;
    const logo = document.querySelector<HTMLImageElement>('img[alt="Logo AMN"]');

    const drawLetterhead = () => {
      if (logo?.complete && logo.naturalWidth > 0) {
        pdf.addImage(logo, 'PNG', pageMargin, 9, 17, 17);
      }

      pdf.setTextColor(25, 25, 25);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.text('ASRAMA MAHASISWA NUSANTARA', 32, 15);
      pdf.setTextColor(193, 0, 0);
      pdf.setFontSize(17);
      pdf.text('SURABAYA', 32, 22);

      pdf.setTextColor(30, 30, 30);
      pdf.setFontSize(8);
      pdf.text('HRIS AMN SURABAYA', metaX, 10);
      pdf.setFont('helvetica', 'normal');
      const address = pdf.splitTextToSize(
        'Alamat: MP7P+WPM, Siwalankerto, Kec. Wonocolo, Surabaya, Jawa Timur 60236',
        metaWidth,
      );
      pdf.text(address, metaX, 14);
      const contactY = 14 + address.length * 3.4 + 1;
      pdf.text('Telepon: 0813-4335-8318', metaX, contactY);
      pdf.text(`Tanggal cetak: ${printedAt}`, metaX, contactY + 4);

      pdf.setDrawColor(110, 110, 110);
      pdf.setLineWidth(0.25);
      pdf.line(pageMargin, 34, pageWidth - pageMargin, 34);
      pdf.setTextColor(25, 25, 25);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.text('DAFTAR PERIZINAN KARYAWAN', pageWidth / 2, 42, { align: 'center' });
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(85, 85, 85);
      const selectedPeriod = month === 'all'
        ? 'Semua Periode'
        : new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(`${month}-01T00:00:00`));
      pdf.text(`Periode: ${selectedPeriod}`, pageWidth / 2, 47, { align: 'center' });
    };

    autoTable(pdf, {
      head: [['No', 'Nama Karyawan', 'Divisi', 'Jenis Perizinan', 'Tanggal Pengajuan', 'Awal Perizinan', 'Akhir Perizinan', 'Status', 'Keterangan']],
      body: visibleRows.map((permit, index) => [
        String(index + 1).padStart(2, '0'),
        permit.employee,
        permit.division,
        permit.type,
        permit.submittedAt || '—',
        permit.from,
        permit.to,
        permit.status,
        permit.reason,
      ]),
      startY: 53,
      margin: { top: 53, right: pageMargin, bottom: 12, left: pageMargin },
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7,
        cellPadding: 1.5,
        lineColor: [34, 34, 34],
        lineWidth: 0.2,
        textColor: [25, 25, 25],
        overflow: 'linebreak',
        valign: 'middle',
      },
      headStyles: { fillColor: [193, 0, 0], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 30 },
        2: { cellWidth: 20 },
        3: { cellWidth: 23 },
        4: { cellWidth: 20 },
        5: { cellWidth: 19 },
        6: { cellWidth: 19 },
        7: { cellWidth: 17 },
        8: { cellWidth: 'auto' },
      },
      didDrawPage: drawLetterhead,
    });

    if (visibleRows.length === 0) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(85, 85, 85);
      pdf.text('Tidak ada data perizinan untuk diekspor.', pageWidth / 2, 61, { align: 'center' });
    }

    pdf.save('perizinan.pdf');
  };
  const close = () => {
    setSelectedEmployeeName(isDirectorRole(user?.role) ? '' : user?.name || '');
    setSelectedDivision('');
    setSelectedPermitType('');
    setSelectedFromDate('');
    setSelectedToDate('');
    setSupportFileName('');
    setDateError('');
    navigate(edit ? `/${role}/permits/${permitId}` : `/${role}/permits`);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    removePermit(deleteTarget.id);
    setDeleteTarget(null);
    setDeleteSucceeded(true);
  };

  if (form) {
    const initial = edit ? record : null;
    const divisionValue = selectedDivision || initial?.division || user.division || '';
    const permitTypeValue = selectedPermitType || initial?.type || 'Izin';
    const fromValue = selectedFromDate || (edit ? toInputDate(initial?.from) : '');
    const toValue = selectedToDate || (edit ? toInputDate(initial?.to) : '');
    const divisionOptions = [...DEPARTMENTS];
    const permitTypeOptions = ['Izin', 'Cuti Tahunan', 'Cuti Hamil', 'Cuti Nikah'];
    const minimumStartDate = !edit
      ? leaveTypesRequiringNotice.includes(permitTypeValue) ? getMinimumNoticeDate() : permitTypeValue === 'Izin' ? getTomorrowDate() : getTodayDate()
      : undefined;
    const minimumEndDate = fromValue || (!edit ? getTodayDate() : undefined);
    const permitEmployeeName = isDirectorRole(user?.role) ? selectedEmployeeName : user.name;
    const maximumEndDate = getMaximumPermitEndDate(permitTypeValue, fromValue, permits, permitEmployeeName, initial?.id);
    const annualLeaveWeekdays = permitTypeValue === 'Cuti Tahunan' ? [0, 6] : undefined;

    return (
      <>
        <div className="permit-background-content" aria-hidden="true" inert>
          <Perizinan backgroundView />
        </div>
        <div className="permit-modal-backdrop">
        <form
          className={`permit-edit-form${approvalPhase ? ' permit-approval-form-hidden' : ''}`}
          onSubmit={(e) => {
            e.preventDefault();
            const failSubmission = (message) => {
              setDateError(message);
              addNotification({ recipientName: user.name, title: 'Pengajuan izin gagal', message });
            };

            if (!fromValue || !toValue) {
              failSubmission('Tanggal awal dan akhir wajib diisi.');
              return;
            }
            if (toValue < fromValue) {
              failSubmission('Tanggal akhir harus sama dengan atau setelah tanggal awal.');
              return;
            }
            if (!edit && fromValue < getTodayDate()) {
              failSubmission('Tanggal awal perizinan tidak boleh sebelum hari ini.');
              return;
            }
            if (!edit && permitTypeValue === 'Izin' && fromValue < getTomorrowDate()) {
              failSubmission('Pengajuan izin harus dilakukan minimal 1 hari sebelum tanggal awal perizinan.');
              return;
            }
            if (permitTypeValue === 'Izin' && toValue > addDaysToDate(fromValue, 1)) {
              failSubmission('Durasi izin biasa maksimal 2 hari.');
              return;
            }
            if (!edit && leaveTypesRequiringNotice.includes(permitTypeValue) && !meetsPermitNoticePeriod(fromValue)) {
              failSubmission('Pengajuan cuti harus dilakukan minimal 7 hari sebelum tanggal awal perizinan.');
              return;
            }
            const requestedDays = permitTypeValue === 'Cuti Tahunan'
              ? getAnnualLeaveDayCount(fromValue, toValue)
              : getPermitDayCount(fromValue, toValue);
            if (permitTypeValue === 'Cuti Nikah' && requestedDays > 3) {
              failSubmission('Cuti Nikah maksimal 3 hari.');
              return;
            }
            if (permitTypeValue === 'Cuti Hamil' && !isWithinCalendarMonths(fromValue, toValue, 3)) {
              failSubmission('Cuti Hamil maksimal 3 bulan.');
              return;
            }
            if (permitTypeValue === 'Cuti Tahunan') {
              const usedDaysByYear = getAnnualUsedDaysByYear(permits, permitEmployeeName, initial?.id);

              const exceedsAnnualAllowance = Object.entries(getAnnualLeaveDaysByYear(fromValue, toValue))
                .some(([year, days]) => (usedDaysByYear[Number(year)] || 0) + days > 12);
              if (exceedsAnnualAllowance) {
                failSubmission('Jatah Cuti Tahunan maksimal 12 hari per tahun.');
                return;
              }
            }
            setDateError('');
            if (!e.currentTarget.reportValidity()) return;

            const formData = new FormData(e.currentTarget);
            const supportFile = formData.get('attachment');
            const uploadedSupportFileName = supportFile instanceof File && supportFile.name
              ? supportFile.name
              : supportFileName || initial?.attachmentName || '';
            if (!edit && isDirectorRole(user?.role) && (!selectedEmployee || selectedEmployee.name === user.name)) {
              return;
            }

            const data = {
              employee: initial?.employee || (isDirectorRole(user?.role) ? selectedEmployeeName : user.name),
              division: isDirectorRole(user?.role) && !edit ? selectedEmployee?.division : formData.get('division'),
              position: isDirectorRole(user?.role) && !edit ? selectedEmployee?.position : formData.get('position'),
              type: formData.get('type'),
              from: fromInputDate(formData.get('from')),
              to: fromInputDate(formData.get('to')),
              reason: formData.get('reason'),
              attachmentName: uploadedSupportFileName,
              days: permitTypeValue === 'Cuti Tahunan'
                ? getAnnualLeaveDayCount(String(formData.get('from')), String(formData.get('to')))
                : getPermitDayCount(formData.get('from'), formData.get('to')),
            };

            if (edit) {
              updatePermit(record.id, data);
              setEditSucceeded(true);
            } else {
              const permitId = addPermit(data);
              addNotification({
                recipientRoles: ['Sekretaris', 'Manajer'],
                title: 'Pengajuan izin baru',
                message: `${data.employee} mengajukan ${data.type}. Menunggu peninjauan.`,
                permitId,
              });
              setAddSucceeded(true);
            }

            setPage(1);
            close();
          }}
        >
          <h2 className="permit-form-title">{edit ? 'Edit Perizinan' : 'Tambah Perizinan'}</h2>

          <label className="permit-form-field">
            <span>Nama</span>
            {isDirectorRole(user?.role) && !edit ? (
              <>
                <input type="hidden" name="employee" value={selectedEmployeeName} />
                <details className="attendance-form-select-menu" name="permit-form-select">
                  <summary className="attendance-filter-trigger attendance-form-select-trigger" data-empty={!selectedEmployeeName}>
                    <span>{selectedEmployeeName || 'Pilih karyawan'}</span>
                    <img src="/assets/figma-chevron-down.svg" alt="" />
                  </summary>
                  <div className="employee-export-options attendance-form-select-options" role="listbox" aria-label="Pilih karyawan">
                    {employees.filter((employee) => employee.name !== user.name).map((employee) => (
                      <button key={employee.id} type="button" role="option" aria-selected={selectedEmployeeName === employee.name} onClick={(event) => {
                        setSelectedEmployeeName(employee.name);
                        setSelectedDivision(employee.division || '');
                        event.currentTarget.closest('details')?.removeAttribute('open');
                      }}>{employee.name}</button>
                    ))}
                  </div>
                </details>
              </>
            ) : (
              <input value={initial?.employee || user.name} readOnly />
            )}
          </label>

          <label className="permit-form-field">
            <span>Divisi</span>
            {edit ? (
              <input name="division" value={initial?.division || ''} readOnly />
            ) : isDirectorRole(user?.role) ? (
              <input value={selectedEmployee?.division || ''} placeholder="Pilih karyawan terlebih dahulu" readOnly required />
            ) : (
              <>
                <input type="hidden" name="division" value={divisionValue} />
                <details className="attendance-form-select-menu" name="permit-form-select">
                  <summary className="attendance-filter-trigger attendance-form-select-trigger" data-empty={!divisionValue}>
                    <span>{divisionValue || 'Pilih divisi'}</span>
                    <img src="/assets/figma-chevron-down.svg" alt="" />
                  </summary>
                  <div className="employee-export-options attendance-form-select-options" role="listbox" aria-label="Pilih divisi">
                    {divisionOptions.map((division) => (
                      <button key={division} type="button" role="option" aria-selected={divisionValue === division} onClick={(event) => {
                        setSelectedDivision(division);
                        event.currentTarget.closest('details')?.removeAttribute('open');
                      }}>{division}</button>
                    ))}
                  </div>
                </details>
              </>
            )}
          </label>

          <label className="permit-form-field">
            <span>Posisi</span>
            {isDirectorRole(user?.role) && !edit ? (
              <input value={selectedEmployee?.position || ''} placeholder="Pilih karyawan terlebih dahulu" readOnly required />
            ) : (
              <input name="position" value={edit ? initial?.position || '' : undefined} defaultValue={edit ? undefined : user.position} readOnly={edit} required />
            )}
          </label>

          <label className="permit-form-field">
            <span>Jenis Perizinan</span>
            <input type="hidden" name="type" value={permitTypeValue} />
            <details className="attendance-form-select-menu" name="permit-form-select">
              <summary className="attendance-filter-trigger attendance-form-select-trigger" data-empty={!permitTypeValue}>
                <span>{permitTypeValue || 'Pilih jenis perizinan'}</span>
                <img src="/assets/figma-chevron-down.svg" alt="" />
              </summary>
              <div className="employee-export-options attendance-form-select-options" role="listbox" aria-label="Pilih jenis perizinan">
                {permitTypeOptions.map((type) => (
                  <button key={type} type="button" role="option" aria-selected={permitTypeValue === type} onClick={(event) => {
                    setSelectedPermitType(type);
                    if (!edit && (leaveTypesRequiringNotice.includes(type) && fromValue < getMinimumNoticeDate()
                      || type === 'Izin' && fromValue < getTomorrowDate()
                      || type === 'Cuti Tahunan' && isWeekendDate(fromValue))) {
                      setSelectedFromDate('');
                    }
                    event.currentTarget.closest('details')?.removeAttribute('open');
                  }}>{type}</button>
                ))}
              </div>
            </details>
          </label>

          <label className="permit-form-field">
            <span>Tanggal Awal Perizinan</span>
            <input type="hidden" name="from" value={fromValue} />
            <details className="attendance-date-menu permit-date-menu" name="permit-form-select">
              <summary className="attendance-filter-trigger attendance-form-select-trigger" data-empty={!fromValue}>
                <img src="/assets/figma-calendar.svg" alt="" />
                <span>{fromValue ? fromInputDate(fromValue) : 'dd/mm/yyyy'}</span>
                <img src="/assets/figma-chevron-down.svg" alt="" />
              </summary>
              <AttendanceDatePicker key={`from-${fromValue}`} value={fromValue || fallbackCalendarDate} initialViewMonth={fallbackCalendarDate} minDate={minimumStartDate} disabledWeekdays={annualLeaveWeekdays} onChange={(value) => {
                setSelectedFromDate(value);
                if (toValue && (toValue < value || (getMaximumPermitEndDate(permitTypeValue, value, permits, permitEmployeeName, initial?.id) && toValue > getMaximumPermitEndDate(permitTypeValue, value, permits, permitEmployeeName, initial?.id)))) {
                  const nextMaximumEndDate = getMaximumPermitEndDate(permitTypeValue, value, permits, permitEmployeeName, initial?.id);
                  setSelectedToDate(toValue < value || !nextMaximumEndDate || nextMaximumEndDate < value ? value : nextMaximumEndDate);
                }
                setDateError('');
              }} />
            </details>
          </label>

          <label className="permit-form-field">
            <span>Tanggal Akhir Perizinan</span>
            <input type="hidden" name="to" value={toValue} />
            <details className="attendance-date-menu permit-date-menu" name="permit-form-select">
              <summary className="attendance-filter-trigger attendance-form-select-trigger" data-empty={!toValue}>
                <img src="/assets/figma-calendar.svg" alt="" />
                <span>{toValue ? fromInputDate(toValue) : 'dd/mm/yyyy'}</span>
                <img src="/assets/figma-chevron-down.svg" alt="" />
              </summary>
              <AttendanceDatePicker key={`to-${toValue}`} value={toValue || fallbackCalendarDate} initialViewMonth={fallbackCalendarDate} minDate={minimumEndDate} maxDate={maximumEndDate} disabledWeekdays={annualLeaveWeekdays} onChange={(value) => { setSelectedToDate(value); setDateError(''); }} />
            </details>
          </label>

          {dateError && <p className="permit-date-error" role="alert">{dateError}</p>}

          <label className="permit-form-field">
            <span>Keterangan</span>
            <textarea
              name="reason"
              defaultValue={initial?.reason}
              placeholder="Tulis keterangan"
              rows={3}
              required
            />
          </label>

          <label className="permit-form-field">
            <span>Berkas Pendukung</span>
            <input
              className={"permit-file"}
              name="attachment"
              type="file"
              accept=".pdf,.jpg,.png"
              onChange={(event) => setSupportFileName(event.target.files?.[0]?.name || '')}
            />
          </label>

          <div className="permit-edit-actions [display:flex] [justify-content:flex-end] [gap:7px] [margin-top:34px] [&_.button]:[width:69px] [&_.button]:[min-width:69px] [&_.button]:[min-height:34px] [&_.button]:[padding:0_10px] [&_.button-outline]:[border-color:#b91c1c] [&_.button-outline]:[color:#b91c1c] [&_.button-outline]:[background:#fff] max-[520px]:[margin-top:17px]">
            <Button className="permit-cancel-button" variant="outline" type="button" onClick={close}>
              Batal
            </Button>

            <button type="submit" className="permit-submit-button [min-height:39px] [display:inline-flex] [align-items:center] [justify-content:center] [gap:8px] [border:1px_solid_transparent] [border-radius:8px] [background:#b91c1c] [color:#fff] [padding:0_17px] [font-size:var(--type-button)]! [font-weight:600] [white-space:nowrap] [transition:.15s] [&:hover]:[background:#cc0000] [font:500_14px/24px_Inter,Arial,sans-serif] [box-shadow:none] max-[520px]:[min-height:40px] [line-height:var(--line-button)]! max-[520px]:[padding:0_12px]">
              {edit ? 'Simpan' : 'Kirim'}
            </button>
          </div>
        </form>
        </div>
      </>
    );
  }

  if (permitId && !approval) {
    return (
      <>
        {editSucceeded && (
          <div
            className="employee-delete-dialog-backdrop success-auto-dismiss"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setEditSucceeded(false);
            }}
          >
            <section
              className="employee-delete-dialog employee-delete-success"
              role="dialog"
              aria-modal="true"
              aria-labelledby="permit-edit-success-title"
              aria-describedby="permit-edit-success-description"
            >
              <h2 id="permit-edit-success-title">Berhasil</h2>
              <p id="permit-edit-success-description">Perubahan perizinan berhasil disimpan</p>
            </section>
          </div>
        )}
        <PageTitle title="Approval" className="employee-list-title permit-detail-page-title" />
        <DataKaryawanBreadcrumb href={`/${role}/permits`} current="Approval" parentLabel="Perizinan" />

        <section className="employee-detail-card permit-detail-card permit-detail-page">
          <div className="permit-detail-heading">
            <h2>Detail Perizinan</h2>

            {!manager && (
              <Button
                className="employee-add-button employee-detail-button"
                onClick={() => navigate(`/${role}/permits/${record.id}/edit`, { state: { permitEditOrigin: 'detail' } })}
              >
                Edit
                <img src="/assets/figma-edit.svg" alt="" />
              </Button>
            )}
          </div>

          <div className="permit-detail-fields">
            {[
              ['Nama', record.employee],
              ['Tanggal Awal Perizinan', record.from],
              ['Divisi', record.division],
              ['Tanggal Akhir Perizinan', record.to],
              ['Posisi', record.position],
              ['Keterangan', record.reason],
              ['Jenis Perizinan', record.type],
              [
                'Berkas Pendukung',
                record.attachmentName || 'Belum ada berkas pendukung',
              ],
            ].map(([key, value]) => (
              <div
                className="permit-detail-field"
                key={key}
              >
                <small>{key}</small>
                {key === 'Berkas Pendukung' && record.attachmentName ? (
                  <button
                    className="permit-attachment-link"
                    type="button"
                    aria-label="Buka berkas pendukung"
                    onClick={() => setAttachmentNotice(true)}
                  >
                    {value}
                  </button>
                ) : <b>{value}</b>}
                {key === 'Berkas Pendukung' && record.attachmentName && attachmentNotice && (
                  <small className="permit-attachment-notice" role="status">Berkas pendukung belum tersedia pada data dummy.</small>
                )}
              </div>
            ))}
            {record.decisionAttachmentName && (
              <div className="permit-detail-field">
                <small>SK Perizinan</small>
                {record.decisionAttachmentData ? (
                  <div className="permit-decision-document">
                    <a className="permit-attachment-link" href={record.decisionAttachmentData} target="_blank" rel="noreferrer">{record.decisionAttachmentName}</a>
                    <button className="permit-decision-download" type="button" onClick={() => void downloadDecisionDocument(record.decisionAttachmentData, record.decisionAttachmentName)} aria-label={`Download ${record.decisionAttachmentName}`} title="Download">
                      <img src="/assets/figma-download.svg" alt="" />
                    </button>
                  </div>
                ) : <b>{record.decisionAttachmentName} (dokumen belum tersimpan)</b>}
              </div>
            )}
          </div>

          <div className="permit-log-heading">
            <h2>Log Perizinan</h2>

            <div className="permit-log-actions">
              {isDirectorRole(user?.role) && hasReviewerApproval(record) && record.status !== 'Ditolak' && (
                <Button
                  className="permit-action-approval"
                  type="button"
                  onClick={() => setLeaveLetterOpen(true)}
                >
                  Surat Persetujuan
                </Button>
              )}
              {canApproveRecord(record) && (
                <Button
                  className="permit-action-approval"
                  to={`/${role}/permits/${record.id}/approval`}
                >
                  Approval
                </Button>
              )}
            </div>
          </div>

          <div className="permit-log-table-wrap">
            <table className="permit-log-table">
              <thead>
                <tr>
                  {[
                    'No',
                    'Aktivitas',
                    'Tanggal',
                    'Status',
                    'Catatan Approval',
                  ].map((item) => (
                    <th key={item}>{item}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {[
                  [
                    '01',
                    'Pengajuan Perizinan',
                    shiftPermitDate(record.from, 0),
                    'Diajukan',
                    '-',
                  ],
                  [
                    '02',
                    'Approval Manajer/Sekretaris',
                    shiftPermitDate(record.from, 1),
                    record.reviewerStatus || (getPermitApprovalStage(record) === 'reviewer'
                      ? record.status === 'Ditolak' ? 'Ditolak' : 'Menunggu'
                      : record.status === 'Ditolak' && !record.directorStatus ? 'Ditolak' : 'Disetujui'),
                    record.reviewerNote || (record.reviewerStatus === 'Ditolak' || (record.status === 'Ditolak' && !record.directorStatus)
                      ? record.approvalNote || 'Pengajuan ditolak'
                      : getPermitApprovalStage(record) === 'reviewer' ? '-' : `Disetujui oleh ${record.reviewerRole || 'Manajer/Sekretaris'}`),
                  ],
                  [
                    '03',
                    'Approval Direktur',
                    shiftPermitDate(record.from, 2),
                    record.reviewerStatus === 'Ditolak' || (record.status === 'Ditolak' && !record.directorStatus)
                      ? 'Tidak diproses'
                      : getPermitApprovalStage(record) === 'reviewer'
                        ? 'Belum diproses'
                        : getPermitApprovalStage(record) === 'director'
                          ? 'Menunggu'
                          : record.directorStatus || record.status,
                    record.directorNote || (getPermitApprovalStage(record) === 'director'
                      ? '-'
                      : record.directorStatus || (getPermitApprovalStage(record) === 'completed' ? 'Tahap Direktur selesai' : '-')),
                  ],
                  [
                    '04',
                    'Perizinan Selesai',
                    shiftPermitDate(record.from, 2),
                    record.status === 'Menunggu'
                      ? 'Menunggu'
                      : record.status === 'Ditolak'
                        ? 'Ditolak'
                        : 'Selesai',
                    '-',
                  ],
                ].map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, index) => (
                      <td key={index}>
                        {index === 3 ? (
                          <span className={`permit-log-status ${cell === 'Ditolak' ? 'is-rejected' : cell === 'Menunggu' ? 'is-pending' : ''}`}>
                            {cell}
                          </span>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        {leaveLetterOpen && isDirectorRole(user?.role) && (
          <SuratPersetujuanCuti
            employee={record.employee}
            position={record.position}
            division={record.division}
            type={record.type}
            days={record.days || getPermitDayCount(toInputDate(record.from), toInputDate(record.to))}
            from={record.from}
            to={record.to}
            reason={record.reason}
            directorName={user.name}
            onClose={() => setLeaveLetterOpen(false)}
          />
        )}
      </>
    );
  }

  if (approval) {
    if (!canApproveRecord(record)) return <Navigate to={`/${role}/permits`} replace />;
    return (
      <>
      <div className="permit-background-content" aria-hidden="true" inert>
        <Perizinan backgroundView />
      </div>
      {approvalPhase ? (
      <div className="permit-modal-backdrop permit-approval-backdrop permit-approval-success-backdrop">
        <section
          className="employee-delete-dialog employee-delete-success"
          role="dialog"
          aria-modal="true"
          aria-labelledby="permit-approval-success-title"
          aria-describedby="permit-approval-success-description"
        >
          <h2 id="permit-approval-success-title">Berhasil</h2>
          <p id="permit-approval-success-description">{approvalSuccessMessage}</p>
        </section>
      </div>
      ) : (
      <div
        className="permit-modal-backdrop permit-approval-backdrop"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) navigate(`/${role}/permits/${permitId}`);
        }}
      >
        <form
          className="permit-edit-form"
          onSubmit={(e) => {
            e.preventDefault();

            const formData = new FormData(e.currentTarget);
            const submitter = (e.nativeEvent as SubmitEvent).submitter;
            const decision = submitter instanceof HTMLButtonElement ? submitter.value : '';
            const note = String(formData.get('note') || '').trim();
            const isInitialReview = initialReviewer;
            const nextStatus = decision === 'Ditolak' ? 'Ditolak' : isInitialReview ? 'Menunggu' : 'Disetujui';
            addNotification(isInitialReview && decision !== 'Ditolak'
              ? {
                  recipientRoles: ['Direktur', 'Super Admin'],
                  title: 'Pengajuan izin menunggu keputusan',
                  message: `${record.employee} — ${record.type} telah diteruskan untuk keputusan Direktur.`,
                  permitId: record.id,
                }
              : {
                  recipientName: record.employee,
                  title: nextStatus === 'Ditolak' ? 'Pengajuan izin ditolak' : 'Pengajuan izin diterima',
                  message: `Pengajuan ${record.type} Anda ${nextStatus === 'Ditolak' ? 'ditolak' : 'telah disetujui'}.${note ? ` Catatan: ${note}` : ''}`,
                  permitId: record.id,
                });
            updatePermit(record.id, isInitialReview
              ? {
                  status: decision === 'Ditolak' ? 'Ditolak' : 'Menunggu',
                  approvalStage: decision === 'Ditolak' ? 'completed' : 'director',
                  reviewerStatus: decision,
                  reviewerRole: user.role,
                  reviewerNote: note,
                  ...(decision === 'Ditolak' ? { approvalNote: note } : {}),
                  ...(approvalFileName ? { decisionAttachmentName: approvalFileName, decisionAttachmentData: approvalFileData } : {}),
                }
              : {
                  status: decision,
                  approvalStage: 'completed',
                  directorStatus: decision,
                  directorRole: user.role,
                  directorNote: note,
                  approvalNote: note,
                  ...(approvalFileName ? { decisionAttachmentName: approvalFileName, decisionAttachmentData: approvalFileData } : {}),
                });
            setApprovalSuccessMessage(decision === 'Ditolak'
              ? 'Pengajuan perizinan ditolak'
              : isInitialReview ? 'Pengajuan diteruskan ke Direktur' : 'Pengajuan perizinan disetujui');
            setApprovalPhase('success');
          }}
        >
          <h2 className="permit-form-title">Approval Perizinan</h2>
          <label className="permit-form-field">
            <span>Nama</span>
            <input value={record.employee} readOnly />
          </label>
          <label className="permit-form-field">
            <span>Catatan Approval</span>
            <textarea
              name="note"
              defaultValue={initialReviewer
                ? record.reviewerNote || ''
                : record.directorNote || record.approvalNote || ''}
              placeholder="Tulis catatan persetujuan"
              rows={3}
            />
          </label>

          {!initialReviewer && isDirectorRole(user?.role) && (
            <label className="permit-form-field">
              <span>Surat Keputusan Perizinan</span>
              <div className="permit-approval-file-field">
                <label className="permit-approval-file-button">
                  Pilih File
                  <input
                    className="sr-only"
                    type="file"
                    accept=".pdf,.jpg,.png"
                    aria-label="Pilih surat keputusan perizinan"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      setApprovalFileName(file.name);
                      const reader = new FileReader();
                      reader.onload = () => setApprovalFileData(typeof reader.result === 'string' ? reader.result : '');
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                <span className={!approvalFileName && !record.decisionAttachmentName ? 'permit-approval-file-placeholder' : undefined}>
                  {approvalFileName || record.decisionAttachmentName || 'Pilih file surat keputusan'}
                </span>
              </div>
            </label>
          )}

          <div className="permit-edit-actions permit-approval-actions">
            <Button className="permit-cancel-button" variant="outline" type="submit" name="decision" value="Ditolak">Ditolak</Button>
            <Button className="permit-submit-button" type="submit" name="decision" value="Disetujui">Diterima</Button>
          </div>
        </form>
      </div>
      )}
      {leaveLetterOpen && isDirectorRole(user?.role) && (
        <SuratPersetujuanCuti
          employee={record.employee}
          position={record.position}
          division={record.division}
          type={record.type}
          days={record.days || getPermitDayCount(toInputDate(record.from), toInputDate(record.to))}
          from={record.from}
          to={record.to}
          reason={record.reason}
          directorName={user.name}
          onClose={() => setLeaveLetterOpen(false)}
        />
      )}
      </>
    );
  }

  return (
    <section className={`[min-width:0] permit-list-scroll-page${user?.role === 'Sekretaris' ? ' permit-page-secretary' : ''}`}>
      {deleteTarget && (
        <div
          className="employee-delete-dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDeleteTarget(null);
          }}
        >
          <section
            className="employee-delete-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="permit-delete-title"
            aria-describedby="permit-delete-description"
          >
            <span className="employee-delete-warning-icon" aria-hidden="true">!</span>
            <h2 id="permit-delete-title">Hapus Perizinan</h2>
            <p id="permit-delete-description">
              Apakah Anda yakin untuk menghapus pengajuan perizinan atas nama {deleteTarget.employee}?
            </p>
            <div className="employee-delete-dialog-actions">
              <Button className="button button-outline" variant="outline" type="button" onClick={() => setDeleteTarget(null)}>
                Batal
              </Button>
              <Button className="button" type="button" onClick={confirmDelete}>Hapus</Button>
            </div>
          </section>
        </div>
      )}
      {deleteSucceeded && (
        <div
          className="employee-delete-dialog-backdrop success-auto-dismiss"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDeleteSucceeded(false);
          }}
        >
          <section
            className="employee-delete-dialog employee-delete-success"
            role="dialog"
            aria-modal="true"
            aria-labelledby="permit-delete-success-title"
            aria-describedby="permit-delete-success-description"
          >
            <h2 id="permit-delete-success-title">Berhasil</h2>
            <p id="permit-delete-success-description">Data perizinan telah berhasil dihapus</p>
          </section>
        </div>
      )}
      {addSucceeded && (
        <div
          className="employee-delete-dialog-backdrop success-auto-dismiss"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAddSucceeded(false);
          }}
        >
          <section
            className="employee-delete-dialog employee-delete-success"
            role="dialog"
            aria-modal="true"
            aria-labelledby="permit-add-success-title"
            aria-describedby="permit-add-success-description"
          >
            <h2 id="permit-add-success-title">Berhasil</h2>
            <p id="permit-add-success-description">Pengajuan perizinan berhasil dikirim</p>
          </section>
        </div>
      )}
      <PageTitle title="Perizinan" className="employee-list-title" />

      <section className="permit-leave-summary" aria-label={`Ringkasan cuti tahunan tahun ${currentCalendarYear}`}>
        {[
          { label: 'Total Cuti Tahunan', value: leaveSummary.entitlement },
          { label: 'Cuti Terpakai', value: leaveSummary.used },
          { label: 'Sisa Cuti', value: leaveSummary.remaining },
        ].map((item) => (
          <article className="permit-leave-summary-card" key={item.label}>
            <div className="permit-leave-summary-top">
              <span className="permit-leave-summary-icon" aria-hidden="true">
                <img src="/assets/dashboard-leave.svg" alt="" />
              </span>
              <span>{item.label}</span>
            </div>
            <p>{item.value}</p>
          </article>
        ))}
      </section>

      <div className="attendance-toolbar permit-toolbar">
        <DataKaryawanSearchBar
          query={query}
          ariaLabel="Cari data perizinan"
          onQueryChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
        />

        <div className="permit-toolbar-actions">
          <details className="attendance-filter-menu attendance-filter-menu--period permit-period-menu" name="permit-filters">
            <summary
              className="attendance-filter-trigger"
              onClick={() => {
                setDraftYear(month !== 'all' ? month.slice(0, 4) : pickerYear || currentCalendarYear);
                setDraftMonth(month !== 'all' ? month.slice(5, 7) : 'all');
                setOpenPicker(null);
              }}
            >
              <span className="attendance-filter-label">
                <img src="/assets/figma-calendar-red.svg" alt="" />
                <span>{month === 'all' ? 'Semua Periode' : new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(`${month}-01T00:00:00`))}</span>
              </span>
              <img className="attendance-filter-chevron" src="/assets/figma-chevron-down-red.svg" alt="" />
            </summary>
            <div className="permit-period-picker-panel" aria-label="Pilih bulan dan tahun">
              <div className="permit-period-picker-controls">
                <div className="permit-period-picker-field">
                  <span>Bulan</span>
                  <div className="permit-period-custom-select">
                    <button
                      className="permit-period-select-trigger"
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={openPicker === 'month'}
                      aria-controls="permit-month-options"
                      onClick={() => setOpenPicker(openPicker === 'month' ? null : 'month')}
                    >
                      {draftMonth === 'all' ? 'Semua Periode' : calendarMonthOptions[Number(draftMonth) - 1]}
                      <img className={openPicker === 'month' ? 'is-open' : ''} src="/assets/figma-chevron-down-red.svg" alt="" />
                    </button>
                    {openPicker === 'month' && (
                      <div className="permit-period-select-options" id="permit-month-options" role="listbox" aria-label="Bulan">
                        <button type="button" role="option" aria-selected={draftMonth === 'all'} onClick={() => { setDraftMonth('all'); setOpenPicker(null); }}>Semua Periode</button>
                        {calendarMonthOptions.map((label, index) => {
                          const value = String(index + 1).padStart(2, '0');
                          return <button key={value} type="button" role="option" aria-selected={draftMonth === value} onClick={() => { setDraftMonth(value); setOpenPicker(null); }}>{label}</button>;
                        })}
                      </div>
                    )}
                  </div>
                </div>
                <div className="permit-period-picker-field">
                  <span>Tahun</span>
                  <div className="permit-period-custom-select">
                    <button
                      className="permit-period-select-trigger"
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={openPicker === 'year'}
                      aria-controls="permit-year-options"
                      onClick={() => setOpenPicker(openPicker === 'year' ? null : 'year')}
                    >
                      {draftYear}
                      <img className={openPicker === 'year' ? 'is-open' : ''} src="/assets/figma-chevron-down-red.svg" alt="" />
                    </button>
                    {openPicker === 'year' && (
                      <div className="permit-period-select-options permit-period-year-options" id="permit-year-options" role="listbox" aria-label="Tahun">
                        {yearOptions.map((year) => (
                          <button key={year} type="button" role="option" aria-selected={draftYear === year} onClick={() => { setDraftYear(year); setOpenPicker(null); }}>{year}</button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="permit-period-month-grid" aria-label="Pilih bulan">
                {calendarMonthOptions.map((label, index) => {
                  const value = String(index + 1).padStart(2, '0');
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={draftMonth === value}
                      onClick={() => setDraftMonth(value)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <div className="permit-period-picker-footer">
                <button
                  className="permit-period-cancel"
                  type="button"
                  onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}
                >
                  Batal
                </button>
                <button
                  className="permit-period-apply"
                  type="button"
                  onClick={(event) => {
                    setPickerYear(draftYear);
                    setMonth(draftMonth === 'all' ? 'all' : `${draftYear}-${draftMonth}`);
                    setPage(1);
                    event.currentTarget.closest('details')?.removeAttribute('open');
                  }}
                >
                  Terapkan
                </button>
              </div>
            </div>
          </details>

          <details className="employee-export-menu">
            <summary className="employee-export-button">
              Export <img src="/assets/figma-export.svg" alt="" />
            </summary>
            <div className="employee-export-options" role="group" aria-label="Pilih format export perizinan">
              <button type="button" onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                void handleExportExcel();
              }}>Excel (.xlsx)</button>
              <button type="button" onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                handleExportPdf();
              }}>PDF (.pdf)</button>
            </div>
          </details>

          {!manager && (
            <Button
              to={`/${role}/permits/new`}
              className="employee-add-button permit-add-button"
            >
              Tambah <img className="size-4 shrink-0 object-contain" src="/assets/figma-plus-white.svg" alt="" />
            </Button>
          )}
        </div>
      </div>

      <Table
        className="permit-data-table"
        columns={[
          { label: 'No', key: 'number' },
          { label: 'Nama Karyawan', key: 'employee' },
          { label: 'Divisi', key: 'division' },
          { label: 'Jenis Perizinan', key: 'type' },
          { label: 'Tanggal Pengajuan', key: 'submittedAt' },
          { label: 'Awal Perizinan', key: 'from' },
          { label: 'Akhir Perizinan', key: 'to' },
          {
            label: 'Status',
            render: (permit) => {
              const status = getPermitStatusForRole(permit, user?.role);
              return <Badge className={`attendance-status-badge ${status === 'Menunggu' ? 'badge-terlambat' : ''} permit-status-badge`}>{status}</Badge>;
            },
          },
          {
            label: 'Action',
            render: (permit) => (
              <div className="permit-row-actions flex items-center gap-2 whitespace-nowrap">
                {self && (
                  <>
                    <Link
                      to={`/${role}/permits/${permit.id}`}
                      aria-label={`Lihat perizinan ${permit.employee}`}
                      className="data-employee-action data-employee-action-view"
                    >
                      <img src="/assets/figma-view.svg" alt="" />
                    </Link>
                    <Link
                      to={`/${role}/permits/${permit.id}/edit`}
                      aria-label={`Edit perizinan ${permit.employee}`}
                      className="data-employee-action data-employee-action-edit"
                    >
                      <img src="/assets/figma-edit.svg" alt="" />
                    </Link>
                  </>
                )}
                {!self && (
                  <Button to={`/${role}/permits/${permit.id}`} className="permit-action-approval">
                    Approval
                  </Button>
                )}
                {!manager && (
                  <button
                    className="data-employee-action data-employee-action-delete"
                    type="button"
                    aria-label={`Hapus perizinan ${permit.employee}`}
                    onClick={() => setDeleteTarget({ id: permit.id, employee: permit.employee })}
                  >
                    <img src="/assets/figma-delete.svg" alt="" />
                  </button>
                )}
              </div>
            ),
          },
        ]}
        rows={pagedRows.map((permit, index) => ({
          ...permit,
          key: permit.id,
          number: String((activePage - 1) * rowsPerPage + index + 1).padStart(2, '0'),
        }))}
        empty="Tidak ada pengajuan perizinan."
      />

      <Pagination size="compact" className="attendance-pagination permit-pagination-sticky" page={activePage} totalPages={totalPages} onPageChange={setPage} label="Navigasi halaman perizinan" />
    </section>
  );
}
