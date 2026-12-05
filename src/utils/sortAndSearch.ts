import type {
  ClientRecord,
  ClientWithLatest,
  ScheduleRow,
  SortDirection,
  WorkRecord,
} from '../types';
import { resolveEffectiveNextDate, resolveIntervalMonths } from './dateUtils';

const jaCollator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

export function compareValues(
  aVal: string | number | null | undefined,
  bVal: string | number | null | undefined,
  direction: SortDirection
): number {
  const dir = direction === 'asc' ? 1 : -1;
  const aEmpty = aVal === null || aVal === undefined || aVal === '';
  const bEmpty = bVal === null || bVal === undefined || bVal === '';
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1; // Always push empty values to the bottom
  if (bEmpty) return -1;

  if (typeof aVal === 'number' && typeof bVal === 'number') {
    return (aVal - bVal) * dir;
  }
  return jaCollator.compare(String(aVal), String(bVal)) * dir;
}

export function normalizeSearchText(text: string | undefined | null): string {
  if (!text) return '';
  return text.normalize('NFKC').toLowerCase().trim();
}

export function matchesSearch(query: string, fields: Array<string | undefined | null>): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = fields.map((f) => normalizeSearchText(f)).join(' ');
  return tokens.every((token) => haystack.includes(token));
}

function isRecordNewer(candidate: WorkRecord, existing: WorkRecord): boolean {
  if (candidate.lastDate !== existing.lastDate) {
    return candidate.lastDate > existing.lastDate;
  }
  if (candidate.lastTime !== existing.lastTime) {
    return candidate.lastTime > existing.lastTime;
  }
  if (candidate.nextDate !== existing.nextDate) {
    return candidate.nextDate > existing.nextDate;
  }
  return true;
}

function getRecordGroupKey(r: {
  clientMasterId?: string;
  clientName: string;
  type: string;
  location: string;
}): string {
  if (r.clientMasterId) {
    return `id:${r.clientMasterId}__loc:${r.location.trim()}`;
  }
  return `name:${r.clientName.trim()}__type:${r.type}__loc:${r.location.trim()}`;
}

/**
 * O(C + R) builder for the unified schedule list.
 * - Preserves distinct locations as distinct rows (fixes multi-location collision bug).
 * - Links records to clients via clientMasterId (with fallback to exact name+type+location).
 * - Synthesizes virtual rows for clients that have no work record yet (per client master entry).
 */
export function buildScheduleRows(
  records: WorkRecord[],
  clients: ClientRecord[]
): ScheduleRow[] {
  const clientById = new Map<string, ClientRecord>();
  const clientByExactKey = new Map<string, ClientRecord>();
  const clientByNameType = new Map<string, ClientRecord>();

  for (const c of clients) {
    clientById.set(c.id, c);
    clientByExactKey.set(`${c.clientName}__${c.type}__${c.location}`, c);
    if (!clientByNameType.has(`${c.clientName}__${c.type}`)) {
      clientByNameType.set(`${c.clientName}__${c.type}`, c);
    }
  }

  const latestByGroup = new Map<string, WorkRecord>();
  for (const r of records) {
    const key = getRecordGroupKey(r);
    const prev = latestByGroup.get(key);
    if (!prev || isRecordNewer(r, prev)) {
      latestByGroup.set(key, r);
    }
  }

  const rows: ScheduleRow[] = [];
  const matchedClientIds = new Set<string>();

  for (const r of latestByGroup.values()) {
    const matchedClient =
      (r.clientMasterId ? clientById.get(r.clientMasterId) : undefined) ??
      clientByExactKey.get(`${r.clientName}__${r.type}__${r.location}`) ??
      clientByNameType.get(`${r.clientName}__${r.type}`);

    if (matchedClient) {
      matchedClientIds.add(matchedClient.id);
    }

    const resolvedInterval = resolveIntervalMonths(
      matchedClient?.intervalMonths ?? r.intervalMonths,
      r.type
    );

    const { date: effectiveNextDate, isEstimated } = resolveEffectiveNextDate(
      r.nextDate,
      r.lastDate,
      r.type,
      resolvedInterval
    );

    rows.push({
      id: r.id,
      clientMasterId: r.clientMasterId ?? matchedClient?.id,
      type: r.type,
      clientId: r.clientId || matchedClient?.clientId || '',
      clientName: r.clientName,
      location: r.location || matchedClient?.location || '',
      phone: r.phone || matchedClient?.phone || '',
      contact: r.contact || matchedClient?.contact || '',
      item: r.item || matchedClient?.item || '',
      amount: r.amount !== '' ? r.amount : matchedClient?.amount || '',
      intervalMonths: resolvedInterval,
      lastDate: r.lastDate,
      lastTime: r.lastTime,
      nextDate: r.nextDate,
      nextTime: r.nextTime,
      memo: r.memo,
      effectiveNextDate,
      isNextDateEstimated: isEstimated,
      nextMonth: effectiveNextDate ? effectiveNextDate.slice(0, 7) : null,
      isVirtual: false,
    });
  }

  // Add client masters that have no associated record yet (exact per-client check)
  for (const c of clients) {
    if (matchedClientIds.has(c.id)) continue;

    const resolvedInterval = resolveIntervalMonths(c.intervalMonths, c.type);
    const { date: effectiveNextDate, isEstimated } = resolveEffectiveNextDate(
      c.nextDate,
      c.lastDate,
      c.type,
      resolvedInterval
    );

    rows.push({
      id: `virtual-${c.id}`,
      clientMasterId: c.id,
      type: c.type,
      clientId: c.clientId,
      clientName: c.clientName,
      location: c.location,
      phone: c.phone,
      contact: c.contact,
      item: c.item,
      amount: c.amount,
      intervalMonths: resolvedInterval,
      lastDate: c.lastDate || '',
      lastTime: c.lastTime || '',
      nextDate: c.nextDate || '',
      nextTime: c.nextTime || '',
      memo: c.memo || '',
      effectiveNextDate,
      isNextDateEstimated: isEstimated,
      nextMonth: effectiveNextDate ? effectiveNextDate.slice(0, 7) : null,
      isVirtual: true,
    });
  }

  return rows;
}

/**
 * O(C + R) builder for the client master directory enriched with latest record dates.
 */
export function buildClientsWithLatest(
  clients: ClientRecord[],
  records: WorkRecord[]
): ClientWithLatest[] {
  const latestByClientId = new Map<string, WorkRecord>();
  const countByClientId = new Map<string, number>();
  const latestByExactKey = new Map<string, WorkRecord>();
  const countByExactKey = new Map<string, number>();

  for (const r of records) {
    if (r.clientMasterId) {
      countByClientId.set(r.clientMasterId, (countByClientId.get(r.clientMasterId) ?? 0) + 1);
      const prev = latestByClientId.get(r.clientMasterId);
      if (!prev || isRecordNewer(r, prev)) {
        latestByClientId.set(r.clientMasterId, r);
      }
    }
    const exactKey = `${r.clientName}__${r.type}__${r.location}`;
    countByExactKey.set(exactKey, (countByExactKey.get(exactKey) ?? 0) + 1);
    const prevExact = latestByExactKey.get(exactKey);
    if (!prevExact || isRecordNewer(r, prevExact)) {
      latestByExactKey.set(exactKey, r);
    }
  }

  return clients.map((c) => {
    const exactKey = `${c.clientName}__${c.type}__${c.location}`;
    const latest = latestByClientId.get(c.id) ?? latestByExactKey.get(exactKey);
    const count = countByClientId.get(c.id) ?? countByExactKey.get(exactKey) ?? 0;

    const resolvedInterval = resolveIntervalMonths(c.intervalMonths, c.type);
    const latestLastDate = latest?.lastDate || c.lastDate || '';
    const rawNext = latest?.nextDate || c.nextDate || '';
    const { date: latestNextDate } = resolveEffectiveNextDate(
      rawNext,
      latestLastDate,
      c.type,
      resolvedInterval
    );

    return {
      ...c,
      intervalMonths: resolvedInterval,
      latestLastDate,
      latestNextDate,
      latestLastTime: latest?.lastTime || c.lastTime || '',
      latestNextTime: latest?.nextTime || c.nextTime || '',
      latestMemo: latest?.memo !== undefined ? latest.memo : c.memo || '',
      recordCount: count,
    };
  });
}
