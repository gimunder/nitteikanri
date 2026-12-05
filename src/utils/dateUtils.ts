import type { MeasurementType } from '../types';

/** Formats a Date object as local YYYY-MM-DD (avoids UTC midnight drift). */
export function formatLocalYMD(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Validates that a YYYY-MM-DD string represents an actual calendar date. */
export function isValidDateStr(ymdStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymdStr)) return false;
  const [y, m, d] = ymdStr.split('-').map(Number);
  if (y < 1900 || y > 2100) return false;
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() + 1 === m &&
    dt.getDate() === d
  );
}

/**
 * Normalizes flexible date input (YYYY-MM-DD, YYYY/M/D, YYYY年M月D日,
 * full-width numerals, 8/7/6-digit compact strings) into canonical YYYY-MM-DD.
 * Returns '' if invalid.
 */
export function normalizeDateStr(dateStr?: string | null): string {
  if (!dateStr) return '';

  // Normalize full-width digits/separators and Japanese year/month/day tokens
  const trimmed = String(dateStr)
    .normalize('NFKC')
    .trim()
    .replace(/[年月.]/g, '/')
    .replace(/日/g, '')
    .replace(/\/+$/, '');

  if (!trimmed) return '';

  let candidate = '';

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    candidate = trimmed;
  } else {
    const parts = trimmed.split(/[/-]/).filter(Boolean);
    if (parts.length === 3 && parts[0].length === 4) {
      const y = parts[0];
      const m = parts[1].padStart(2, '0');
      const d = parts[2].padStart(2, '0');
      candidate = `${y}-${m}-${d}`;
    } else if (parts.length === 2 && parts[0].length === 4) {
      const y = parts[0];
      const rest = parts[1];
      if (rest.length === 3) {
        candidate = `${y}-0${rest.slice(0, 1)}-${rest.slice(1, 3)}`;
      } else if (rest.length === 4) {
        candidate = `${y}-${rest.slice(0, 2)}-${rest.slice(2, 4)}`;
      }
    }

    if (!candidate) {
      const digits = trimmed.replace(/\D/g, '');
      if (digits.length === 8) {
        candidate = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
      } else if (digits.length === 7) {
        // Try YYYY + 0M + DD first; if invalid, try YYYY + MM + 0D
        const opt1 = `${digits.slice(0, 4)}-0${digits.slice(4, 5)}-${digits.slice(5, 7)}`;
        const opt2 = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-0${digits.slice(6, 7)}`;
        candidate = isValidDateStr(opt1) ? opt1 : opt2;
      } else if (digits.length === 6) {
        candidate = `20${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4, 6)}`;
      }
    }
  }

  return candidate && isValidDateStr(candidate) ? candidate : '';
}

/** Formats YYYY-MM-DD as YYYY/M/D for compact Japanese display. */
export function formatDateForDisplay(dateStr?: string | null): string {
  if (!dateStr) return '';
  const norm = normalizeDateStr(dateStr);
  if (!norm) return '';
  const [y, m, d] = norm.split('-');
  return `${y}/${parseInt(m, 10)}/${parseInt(d, 10)}`;
}

/** Default interval in months by measurement type (環境測定: 6, マスク: 12). */
export function getDefaultIntervalMonths(type: MeasurementType): number {
  return type === '環境測定' ? 6 : 12;
}

/** Sanitizes a custom interval value (integer 1..120) or returns undefined. */
export function sanitizeIntervalMonths(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const cleaned = String(raw)
    .normalize('NFKC')
    .replace(/[^\d.]/g, '')
    .trim();
  if (!cleaned) return undefined;
  const n = Math.round(Number(cleaned));
  if (!Number.isFinite(n) || n < 1 || n > 120) return undefined;
  return n;
}

/** Resolves effective measurement interval in months (custom or type default). */
export function resolveIntervalMonths(
  intervalMonths: number | undefined | null,
  type: MeasurementType
): number {
  const valid = sanitizeIntervalMonths(intervalMonths);
  return valid ?? getDefaultIntervalMonths(type);
}

/**
 * Calculates the next scheduled date using custom intervalMonths (or +6m for 環境測定, +12m for マスク),
 * clamping month-end overflow (e.g. 5/31 + 6m -> 11/30, 8/31 + 6m -> 2/28 or 2/29).
 */
export function calcNextDate(
  baseDateStr: string | undefined | null,
  type: MeasurementType,
  intervalMonths?: number | null
): string {
  const norm = normalizeDateStr(baseDateStr);
  if (!norm) return '';
  const [y, m, d] = norm.split('-').map(Number);

  const addMonths = resolveIntervalMonths(intervalMonths, type);
  const targetMonthIndex = m - 1 + addMonths;
  const targetDate = new Date(y, targetMonthIndex, d);

  const expectedMonth = ((targetMonthIndex % 12) + 12) % 12;
  if (targetDate.getMonth() !== expectedMonth) {
    targetDate.setDate(0);
  }

  return formatLocalYMD(targetDate);
}

/** Resolves effective next date (explicit nextDate, or auto-calculated from lastDate). */
export function resolveEffectiveNextDate(
  nextDate: string | undefined | null,
  lastDate: string | undefined | null,
  type: MeasurementType,
  intervalMonths?: number | null
): { date: string; isEstimated: boolean } {
  const normNext = normalizeDateStr(nextDate);
  if (normNext) {
    return { date: normNext, isEstimated: false };
  }
  const computed = calcNextDate(lastDate, type, intervalMonths);
  return { date: computed, isEstimated: Boolean(computed) };
}

/** Formats YYYY-MM as YYYY年M月 for headings and print output. */
export function formatYearMonthLabel(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-');
  return `${y}年${parseInt(m, 10)}月`;
}
