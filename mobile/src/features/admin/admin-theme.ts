import { Platform } from 'react-native';

export const adminTheme = {
  colors: {
    bgCanvas: '#F4F7F5',
    surface: '#FFFFFF',
    surfaceSubtle: '#F6FAF7',
    border: '#DCE7DF',
    borderStrong: '#C2D6C9',
    textPrimary: '#15291E',
    textSecondary: '#476152',
    textMuted: '#6F8778',
    accent: '#188547',
    accentHover: '#136B39',
    accentSoft: '#EAF7EF',
    accentBorder: '#9FD6B5',
    chipBg: '#ECF3EE',
    chipBorder: '#D8E7DD',
    dangerBg: '#FDF1F0',
    dangerBorder: '#F2BFBD',
    dangerText: '#A62D2A',
    successBg: '#E7F6EC',
    successBorder: '#9BD8B2',
    successText: '#146C38',
    warningBg: '#FDF8E8',
    warningText: '#8F5B0B',
    infoBg: '#EBF6F8',
    infoText: '#0E5F76',
  },
  radius: {
    card: 16,
    md: 12,
    input: 10,
    pill: 9999,
  },
} as const;

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

export function formatDateVn(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeVn(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const str = String(raw);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsvFile(
  fileName: string,
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>,
): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const csvBody = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}
