import type { ClientRecord, MeasurementType, WorkRecord } from '../types';
import { normalizeDateStr, sanitizeIntervalMonths } from './dateUtils';

export const STORAGE_KEYS = {
  clients: 'kankyo_clients',
  records: 'kankyo_records',
  activeTab: 'kankyo_activeTab',
  filterMonth: 'kankyo_filterMonth',
  showOverdueOnly: 'kankyo_showOverdueOnly',
  hideOverdue: 'kankyo_hideOverdue',
  clientSort: 'kankyo_clientSort',
  recordSort: 'kankyo_recordSort',
} as const;

export function generateId(prefix = ''): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}${crypto.randomUUID()}`;
  }
  return `${prefix}${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`Failed to read localStorage key "${key}":`, err);
    return fallback;
  }
}

export function saveStorage<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn(`Failed to write localStorage key "${key}":`, err);
    return false;
  }
}

function normalizeMeasurementType(raw: unknown): MeasurementType {
  return raw === 'マスク' ? 'マスク' : '環境測定';
}

export function sanitizeAmount(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  const normalized = String(raw).normalize('NFKC').replace(/,/g, '').trim();
  if (!normalized) return '';
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return '';
  return String(Math.round(num));
}

/**
 * Cleans and normalizes legacy client objects on initial load
 * (strips temporary latest* fields, normalizes dates, trims strings).
 */
export function sanitizeClients(rawList: unknown): ClientRecord[] {
  if (!Array.isArray(rawList)) return [];
  const seenIds = new Set<string>();

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : generateId('c_');
      while (seenIds.has(id)) {
        id = generateId('c_');
      }
      seenIds.add(id);

      return {
        id,
        type: normalizeMeasurementType(item.type),
        clientId: String(item.clientId ?? '').trim(),
        clientName: String(item.clientName ?? '').trim(),
        location: String(item.location ?? '').trim(),
        phone: String(item.phone ?? '').trim(),
        contact: String(item.contact ?? '').trim(),
        item: String(item.item ?? '').trim(),
        amount: sanitizeAmount(item.amount),
        intervalMonths: sanitizeIntervalMonths(item.intervalMonths),
        lastDate: normalizeDateStr(String(item.lastDate ?? '')),
        lastTime: String(item.lastTime ?? '').trim(),
        nextDate: normalizeDateStr(String(item.nextDate ?? '')),
        nextTime: String(item.nextTime ?? '').trim(),
        memo: String(item.memo ?? ''),
      };
    })
    .filter((c) => c.clientName.length > 0);
}

/**
 * Cleans and normalizes legacy work records on initial load and backfills
 * clientMasterId for records saved by earlier versions of the HTML app.
 */
export function sanitizeRecords(rawList: unknown, clients: ClientRecord[]): WorkRecord[] {
  if (!Array.isArray(rawList)) return [];
  const seenIds = new Set<string>();

  const exactClientMap = new Map<string, string>();
  const fallbackClientMap = new Map<string, string>();

  for (const c of clients) {
    exactClientMap.set(`${c.clientName}__${c.type}__${c.location}`, c.id);
    if (!fallbackClientMap.has(`${c.clientName}__${c.type}`)) {
      fallbackClientMap.set(`${c.clientName}__${c.type}`, c.id);
    }
  }
  const clientIdSet = new Set(clients.map((c) => c.id));

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      let id =
        typeof item.id === 'string' && item.id.trim() && !item.id.startsWith('virtual-')
          ? item.id.trim()
          : generateId('r_');
      while (seenIds.has(id)) {
        id = generateId('r_');
      }
      seenIds.add(id);

      const type = normalizeMeasurementType(item.type);
      const clientName = String(item.clientName ?? '').trim();
      const location = String(item.location ?? '').trim();

      let clientMasterId =
        typeof item.clientMasterId === 'string' && clientIdSet.has(item.clientMasterId)
          ? item.clientMasterId
          : undefined;

      if (!clientMasterId) {
        clientMasterId =
          exactClientMap.get(`${clientName}__${type}__${location}`) ??
          fallbackClientMap.get(`${clientName}__${type}`);
      }

      return {
        id,
        clientMasterId,
        type,
        clientId: String(item.clientId ?? '').trim(),
        clientName,
        location,
        phone: String(item.phone ?? '').trim(),
        contact: String(item.contact ?? '').trim(),
        lastDate: normalizeDateStr(String(item.lastDate ?? '')),
        lastTime: String(item.lastTime ?? '').trim(),
        nextDate: normalizeDateStr(String(item.nextDate ?? '')),
        nextTime: String(item.nextTime ?? '').trim(),
        item: String(item.item ?? '').trim(),
        amount: sanitizeAmount(item.amount),
        intervalMonths: sanitizeIntervalMonths(item.intervalMonths),
        memo: String(item.memo ?? ''),
      };
    })
    .filter((r) => r.clientName.length > 0);
}
