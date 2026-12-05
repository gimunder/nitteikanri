import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Download, Plus, Printer, Search, Upload, X } from 'lucide-react';
import { ClientModal, type ClientFormValues } from './components/ClientModal';
import { ClientTable } from './components/ClientTable';
import { ConfirmDialog, type ConfirmDialogState } from './components/ConfirmDialog';
import { CsvImportModal, type CsvImportMode } from './components/CsvImportModal';
import { RecordModal, type RecordFormValues } from './components/RecordModal';
import { ScheduleTable } from './components/ScheduleTable';
import { Toast } from './components/Toast';
import { INITIAL_CLIENTS, INITIAL_RECORDS } from './data/initialData';
import type {
  ClientRecord,
  ClientSortKey,
  ClientWithLatest,
  MeasurementType,
  RecordSortKey,
  ScheduleRow,
  SortConfig,
  TabKey,
  ToastMessage,
  WorkRecord,
} from './types';
import {
  calcNextDate,
  formatDateForDisplay,
  formatLocalYMD,
  formatYearMonthLabel,
  getDefaultIntervalMonths,
  normalizeDateStr,
  resolveIntervalMonths,
} from './utils/dateUtils';
import {
  buildClientsWithLatest,
  buildScheduleRows,
  compareValues,
  matchesSearch,
} from './utils/sortAndSearch';
import {
  CLIENT_CSV_HEADERS,
  buildClientExportRows,
  downloadCsvFile,
  isRecordLinkedToClient,
  type ParsedCsvClientRow,
} from './utils/csvUtils';
import {
  STORAGE_KEYS,
  generateId,
  loadStorage,
  sanitizeClients,
  sanitizeRecords,
  saveStorage,
} from './utils/storage';

type OverdueFilterMode = 'all' | 'only' | 'hide';

const NAV_TABS: Array<{ key: TabKey; label: string; printTitle: string }> = [
  { key: '次回予定', label: '次回予定', printTitle: '次回測定カレンダー' },
  { key: '環境測定', label: '環境測定', printTitle: '作業日程（環境測定）' },
  { key: 'マスク', label: 'マスク', printTitle: '作業日程（マスクフィットテスト）' },
  { key: '顧客名簿', label: '顧客名簿', printTitle: '顧客名簿一覧' },
];

function loadInitialData(): { clients: ClientRecord[]; records: WorkRecord[] } {
  const rawClients = loadStorage<unknown>(STORAGE_KEYS.clients, INITIAL_CLIENTS);
  const clients = sanitizeClients(rawClients);
  const rawRecords = loadStorage<unknown>(STORAGE_KEYS.records, INITIAL_RECORDS);
  const records = sanitizeRecords(rawRecords, clients);
  return { clients, records };
}

function loadInitialOverdueMode(): OverdueFilterMode {
  const only = loadStorage<boolean>(STORAGE_KEYS.showOverdueOnly, false);
  if (only) return 'only';
  const hide = loadStorage<boolean>(STORAGE_KEYS.hideOverdue, false);
  if (hide) return 'hide';
  return 'all';
}

export default function App() {
  const initial = useMemo(() => loadInitialData(), []);

  const [clients, setClients] = useState<ClientRecord[]>(initial.clients);
  const [records, setRecords] = useState<WorkRecord[]>(initial.records);

  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    const saved = loadStorage<string>(STORAGE_KEYS.activeTab, '次回予定');
    return NAV_TABS.some((t) => t.key === saved) ? (saved as TabKey) : '次回予定';
  });

  const [filterMonth, setFilterMonth] = useState<string>(() =>
    loadStorage<string>(STORAGE_KEYS.filterMonth, '')
  );
  const [overdueMode, setOverdueMode] = useState<OverdueFilterMode>(() => loadInitialOverdueMode());
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [clientSortConfig, setClientSortConfig] = useState<SortConfig<ClientSortKey>>(() => {
    const saved = loadStorage<SortConfig<ClientSortKey>>(STORAGE_KEYS.clientSort, {
      key: 'type',
      direction: 'asc',
    });
    return saved?.key ? saved : { key: 'type', direction: 'asc' };
  });

  const [recordSortConfig, setRecordSortConfig] = useState<SortConfig<RecordSortKey>>(() => {
    const saved = loadStorage<SortConfig<string>>(STORAGE_KEYS.recordSort, {
      key: 'effectiveNextDate',
      direction: 'asc',
    });
    const migratedKey: RecordSortKey =
      saved?.key === 'nextDate'
        ? 'effectiveNextDate'
        : ((saved?.key as RecordSortKey) || 'effectiveNextDate');
    return { key: migratedKey, direction: saved?.direction === 'desc' ? 'desc' : 'asc' };
  });

  const [recordModalValues, setRecordModalValues] = useState<RecordFormValues | null>(null);
  const [clientModalValues, setClientModalValues] = useState<ClientFormValues | null>(null);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState<boolean>(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Keep todayStr fresh even if the tab stays open past midnight
  const [todayStr, setTodayStr] = useState<string>(() => formatLocalYMD(new Date()));
  useEffect(() => {
    const syncToday = () => {
      const now = formatLocalYMD(new Date());
      setTodayStr((prev) => (prev === now ? prev : now));
    };
    const timer = window.setInterval(syncToday, 60_000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncToday();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Safe persistence to localStorage
  useEffect(() => {
    saveStorage(STORAGE_KEYS.clients, clients);
  }, [clients]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.records, records);
  }, [records]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.activeTab, activeTab);
  }, [activeTab]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.filterMonth, filterMonth);
  }, [filterMonth]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.showOverdueOnly, overdueMode === 'only');
    saveStorage(STORAGE_KEYS.hideOverdue, overdueMode === 'hide');
  }, [overdueMode]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.clientSort, clientSortConfig);
  }, [clientSortConfig]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.recordSort, recordSortConfig);
  }, [recordSortConfig]);

  const showToast = useCallback((message: Omit<ToastMessage, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ ...message, id: generateId('t_') });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // O(C + R) derived datasets
  const allScheduleRows = useMemo(() => buildScheduleRows(records, clients), [records, clients]);

  const overdueCount = useMemo(
    () =>
      allScheduleRows.filter((r) => Boolean(r.effectiveNextDate && r.effectiveNextDate < todayStr))
        .length,
    [allScheduleRows, todayStr]
  );

  const clientsWithLatest = useMemo(
    () => buildClientsWithLatest(clients, records),
    [clients, records]
  );

  const sortedClients = useMemo(() => {
    const filtered = clientsWithLatest.filter((c) =>
      matchesSearch(searchTerm, [c.clientName, c.clientId, c.location, c.contact, c.item])
    );

    return filtered.sort((a, b) => {
      if (clientSortConfig.key === 'type') {
        const aVal = a.type === '環境測定' ? 0 : 1;
        const bVal = b.type === '環境測定' ? 0 : 1;
        if (aVal !== bVal) {
          return clientSortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal;
        }
        return compareValues(a.clientId, b.clientId, 'asc');
      }
      return compareValues(a[clientSortConfig.key], b[clientSortConfig.key], clientSortConfig.direction);
    });
  }, [clientsWithLatest, searchTerm, clientSortConfig]);

  const clientTypeCounts = useMemo(() => {
    let env = 0;
    let mask = 0;
    for (const c of sortedClients) {
      if (c.type === '環境測定') env += 1;
      else mask += 1;
    }
    return { env, mask };
  }, [sortedClients]);

  const sortedScheduleRows = useMemo(() => {
    if (activeTab === '顧客名簿') return [];

    const filtered = allScheduleRows.filter((r) => {
      const isOverdue = Boolean(r.effectiveNextDate && r.effectiveNextDate < todayStr);
      const isMatchSearch = matchesSearch(searchTerm, [
        r.clientName,
        r.clientId,
        r.location,
        r.contact,
        r.item,
        r.memo,
      ]);

      if (!isMatchSearch) return false;

      if (activeTab === '次回予定') {
        if (overdueMode === 'only') return isOverdue;
        const isTargetMonth = filterMonth ? r.nextMonth === filterMonth : true;
        if (overdueMode === 'hide') return isTargetMonth && !isOverdue;
        return isTargetMonth || isOverdue;
      }

      if (r.type !== activeTab) return false;
      if (overdueMode === 'hide' && isOverdue) return false;
      if (overdueMode === 'only' && !isOverdue) return false;
      return true;
    });

    return filtered.sort((a, b) => {
      if (recordSortConfig.key === 'amount') {
        const aNum = a.amount === '' ? null : Number(a.amount);
        const bNum = b.amount === '' ? null : Number(b.amount);
        return compareValues(aNum, bNum, recordSortConfig.direction);
      }
      return compareValues(
        a[recordSortConfig.key],
        b[recordSortConfig.key],
        recordSortConfig.direction
      );
    });
  }, [allScheduleRows, activeTab, searchTerm, filterMonth, overdueMode, recordSortConfig, todayStr]);

  const handleRequestClientSort = useCallback((key: ClientSortKey) => {
    setClientSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
  }, []);

  const handleRequestRecordSort = useCallback((key: RecordSortKey) => {
    setRecordSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
  }, []);

  const handleTabChange = (tab: TabKey) => {
    setActiveTab(tab);
    setSearchTerm('');
    if (tab !== '次回予定' && overdueMode === 'only') {
      setOverdueMode('all');
    }
  };

  // --- Client CRUD ---
  const openNewClientModal = () => {
    setClientModalValues({
      id: '',
      type: '環境測定',
      clientId: '',
      clientName: '',
      location: '',
      phone: '',
      contact: '',
      item: '',
      amount: '',
      intervalMonths: getDefaultIntervalMonths('環境測定'),
      lastDate: '',
      lastTime: '',
      nextDate: '',
      nextTime: '',
      memo: '',
    });
  };

  const openEditClientModal = (client: ClientWithLatest) => {
    setClientModalValues({
      id: client.id,
      type: client.type,
      clientId: client.clientId,
      clientName: client.clientName,
      location: client.location,
      phone: client.phone,
      contact: client.contact,
      item: client.item,
      amount: client.amount,
      intervalMonths: resolveIntervalMonths(client.intervalMonths, client.type),
      lastDate: client.latestLastDate,
      lastTime: client.latestLastTime,
      nextDate: client.latestNextDate,
      nextTime: client.latestNextTime,
      memo: client.latestMemo,
    });
  };

  const handleChangeClientInterval = (client: ClientWithLatest, months: number) => {
    const prevClients = clients;
    const prevRecords = records;
    const recalculatedNext = client.latestLastDate
      ? calcNextDate(client.latestLastDate, client.type, months)
      : client.latestNextDate;

    setClients((prev) =>
      prev.map((c) =>
        c.id === client.id
          ? {
              ...c,
              intervalMonths: months,
              nextDate: recalculatedNext || c.nextDate || '',
            }
          : c
      )
    );

    setRecords((prev) => {
      const related = prev.filter((r) => isRecordLinkedToClient(r, client));
      if (related.length === 0) return prev;
      const latestId = related.reduce((best, curr) =>
        curr.lastDate >= best.lastDate ? curr : best
      ).id;

      return prev.map((r) => {
        if (!isRecordLinkedToClient(r, client)) return r;
        if (r.id === latestId) {
          return {
            ...r,
            intervalMonths: months,
            nextDate: r.lastDate ? calcNextDate(r.lastDate, r.type, months) : r.nextDate,
          };
        }
        return { ...r, intervalMonths: months };
      });
    });

    showToast({
      text: `「${client.clientName}」の測定周期を ${months}ヶ月 に変更しました${
        recalculatedNext ? `（次回予定: ${formatDateForDisplay(recalculatedNext)}）` : ''
      }。`,
      tone: 'success',
      onUndo: () => {
        setClients(prevClients);
        setRecords(prevRecords);
      },
    });
  };

  const handleSaveClient = (values: ClientFormValues) => {
    const cleanClient: ClientRecord = {
      id: values.id || generateId('c_'),
      type: values.type,
      clientId: values.clientId,
      clientName: values.clientName,
      location: values.location,
      phone: values.phone,
      contact: values.contact,
      item: values.item,
      amount: values.amount,
      intervalMonths: values.intervalMonths,
      lastDate: values.lastDate,
      lastTime: values.lastTime,
      nextDate: values.nextDate,
      nextTime: values.nextTime,
      memo: values.memo,
    };

    if (values.id) {
      const original = clients.find((c) => c.id === values.id);
      setClients((prev) => prev.map((c) => (c.id === values.id ? cleanClient : c)));

      // Sync only records belonging to this specific client master (preserves other locations)
      if (original) {
        setRecords((prev) => {
          const belongsToClient = (r: WorkRecord) =>
            r.clientMasterId === original.id ||
            (!r.clientMasterId &&
              r.clientName === original.clientName &&
              r.type === original.type &&
              r.location === original.location);

          const related = prev.filter(belongsToClient);
          if (related.length === 0) return prev;

          const latestId = related.reduce((best, curr) =>
            curr.lastDate >= best.lastDate ? curr : best
          ).id;

          return prev.map((r) => {
            if (!belongsToClient(r)) return r;
            if (r.id === latestId) {
              return {
                ...r,
                clientMasterId: cleanClient.id,
                type: cleanClient.type,
                clientId: cleanClient.clientId,
                clientName: cleanClient.clientName,
                location: cleanClient.location,
                phone: cleanClient.phone,
                contact: cleanClient.contact,
                item: cleanClient.item,
                amount: cleanClient.amount,
                intervalMonths: cleanClient.intervalMonths,
                lastDate: cleanClient.lastDate || r.lastDate,
                lastTime: cleanClient.lastTime ?? r.lastTime,
                nextDate: cleanClient.nextDate || r.nextDate,
                nextTime: cleanClient.nextTime ?? r.nextTime,
                memo: cleanClient.memo ?? r.memo,
              };
            }
            return {
              ...r,
              clientMasterId: cleanClient.id,
              type: cleanClient.type,
              clientId: cleanClient.clientId,
              clientName: cleanClient.clientName,
              intervalMonths: cleanClient.intervalMonths,
            };
          });
        });
      }
      showToast({ text: `「${cleanClient.clientName}」の顧客情報を更新しました。`, tone: 'success' });
    } else {
      setClients((prev) => [...prev, cleanClient]);
      showToast({ text: `「${cleanClient.clientName}」を顧客名簿に登録しました。`, tone: 'success' });
    }

    setClientModalValues(null);
  };

  const requestDeleteClient = (client: ClientWithLatest) => {
    const belongsToClient = (r: WorkRecord) =>
      r.clientMasterId === client.id ||
      (!r.clientMasterId &&
        r.clientName === client.clientName &&
        r.type === client.type &&
        r.location === client.location);

    const relatedCount = records.filter(belongsToClient).length;

    setConfirmDialog({
      title: '顧客を削除しますか？',
      message:
        relatedCount > 0
          ? `「${client.clientName}${client.location ? `（${client.location}）` : ''}」を顧客名簿から削除します。\n関連する作業日程データ ${relatedCount} 件も同時に削除されます。`
          : `「${client.clientName}${client.location ? `（${client.location}）` : ''}」を顧客名簿から削除します。`,
      confirmLabel: '削除する',
      tone: 'danger',
      onConfirm: () => {
        const prevClients = clients;
        const prevRecords = records;
        setClients((prev) => prev.filter((c) => c.id !== client.id));
        setRecords((prev) => prev.filter((r) => !belongsToClient(r)));
        showToast({
          text: `「${client.clientName}」を削除しました。`,
          onUndo: () => {
            setClients(prevClients);
            setRecords(prevRecords);
          },
        });
      },
    });
  };

  // --- Record CRUD ---
  const openNewRecordModal = () => {
    const defaultType: MeasurementType = activeTab === 'マスク' ? 'マスク' : '環境測定';
    const defaultInterval = getDefaultIntervalMonths(defaultType);
    setRecordModalValues({
      id: '',
      type: defaultType,
      clientId: '',
      clientName: '',
      location: '',
      phone: '',
      contact: '',
      lastDate: todayStr,
      lastTime: '09:00',
      nextDate: calcNextDate(todayStr, defaultType, defaultInterval),
      nextTime: '09:00',
      item: defaultType === 'マスク' ? 'マスクフィットテスト' : '',
      amount: '',
      intervalMonths: defaultInterval,
      memo: '',
    });
  };

  const openEditRecordModal = (row: ScheduleRow) => {
    setRecordModalValues({
      id: row.id,
      clientMasterId: row.clientMasterId,
      type: row.type,
      clientId: row.clientId,
      clientName: row.clientName,
      location: row.location,
      phone: row.phone,
      contact: row.contact,
      lastDate: row.lastDate,
      lastTime: row.lastTime,
      nextDate: row.nextDate || row.effectiveNextDate,
      nextTime: row.nextTime,
      item: row.item,
      amount: row.amount,
      intervalMonths: resolveIntervalMonths(row.intervalMonths, row.type),
      memo: row.memo,
    });
  };

  const openCopyRecordModal = (row: ScheduleRow) => {
    const interval = resolveIntervalMonths(row.intervalMonths, row.type);
    setRecordModalValues({
      id: '',
      clientMasterId: row.clientMasterId,
      type: row.type,
      clientId: row.clientId,
      clientName: row.clientName,
      location: row.location,
      phone: row.phone,
      contact: row.contact,
      lastDate: todayStr,
      lastTime: row.nextTime || row.lastTime || '09:00',
      nextDate: calcNextDate(todayStr, row.type, interval),
      nextTime: row.nextTime || row.lastTime || '09:00',
      item: row.item,
      amount: row.amount,
      intervalMonths: interval,
      memo: row.memo,
    });
  };

  const handleSaveRecord = (values: RecordFormValues) => {
    // Match exact client master by ID or (clientName + type + location) so multi-location clients don't collide
    const existingClient =
      (values.clientMasterId ? clients.find((c) => c.id === values.clientMasterId) : undefined) ??
      clients.find(
        (c) =>
          c.clientName.trim() === values.clientName &&
          c.type === values.type &&
          c.location.trim() === values.location
      );

    let resolvedMasterId = existingClient?.id;

    if (!existingClient) {
      resolvedMasterId = generateId('c_');
      const newClient: ClientRecord = {
        id: resolvedMasterId,
        type: values.type,
        clientId: values.clientId,
        clientName: values.clientName,
        location: values.location,
        phone: values.phone,
        contact: values.contact,
        item: values.item,
        amount: values.amount,
        intervalMonths: values.intervalMonths,
        lastDate: values.lastDate,
        lastTime: values.lastTime,
        nextDate: values.nextDate,
        nextTime: values.nextTime,
        memo: values.memo,
      };
      setClients((prev) => [...prev, newClient]);
    } else {
      setClients((prev) =>
        prev.map((c) =>
          c.id === existingClient.id
            ? {
                ...c,
                clientId: values.clientId || c.clientId,
                phone: values.phone || c.phone,
                contact: values.contact || c.contact,
                location: values.location || c.location,
                item: values.item || c.item,
                amount: values.amount !== '' ? values.amount : c.amount,
                intervalMonths: values.intervalMonths,
                lastDate: values.lastDate,
                lastTime: values.lastTime,
                nextDate: values.nextDate,
                nextTime: values.nextTime,
                memo: values.memo,
              }
            : c
        )
      );
    }

    const isExistingRealRecord = Boolean(values.id && !values.id.startsWith('virtual-'));
    const savedRecord: WorkRecord = {
      id: isExistingRealRecord ? values.id : generateId('r_'),
      clientMasterId: resolvedMasterId,
      type: values.type,
      clientId: values.clientId,
      clientName: values.clientName,
      location: values.location,
      phone: values.phone,
      contact: values.contact,
      lastDate: values.lastDate,
      lastTime: values.lastTime,
      nextDate: values.nextDate,
      nextTime: values.nextTime,
      item: values.item,
      amount: values.amount,
      intervalMonths: values.intervalMonths,
      memo: values.memo,
    };

    if (isExistingRealRecord) {
      setRecords((prev) => prev.map((r) => (r.id === savedRecord.id ? savedRecord : r)));
      showToast({ text: `「${savedRecord.clientName}」の作業日程を更新しました。`, tone: 'success' });
    } else {
      setRecords((prev) => [...prev, savedRecord]);
      showToast({ text: `「${savedRecord.clientName}」の作業日程を登録しました。`, tone: 'success' });
    }

    setRecordModalValues(null);
  };

  const requestQuickRenew = (row: ScheduleRow) => {
    const interval = resolveIntervalMonths(row.intervalMonths, row.type);
    const baseDate = normalizeDateStr(row.effectiveNextDate) || todayStr;
    const newNextDate = calcNextDate(baseDate, row.type, interval);
    const displayBaseDate = row.effectiveNextDate
      ? formatDateForDisplay(row.effectiveNextDate)
      : `本日 (${formatDateForDisplay(todayStr)})`;

    setConfirmDialog({
      title: '測定完了として更新しますか？',
      message: `対象: ${row.clientName}${row.location ? `（${row.location}）` : ''}（周期: ${interval}ヶ月）\n前回測定日を ${displayBaseDate}、次回予定日を ${formatDateForDisplay(newNextDate)} に更新します。\n交渉履歴・メモはそのまま引き継がれます。`,
      confirmLabel: '完了更新を実行',
      tone: 'success',
      onConfirm: () => {
        const prevRecords = records;
        const prevClients = clients;
        const newLastTime = row.nextTime || row.lastTime;

        const renewed: WorkRecord = {
          id: row.isVirtual ? generateId('r_') : row.id,
          clientMasterId: row.clientMasterId,
          type: row.type,
          clientId: row.clientId,
          clientName: row.clientName,
          location: row.location,
          phone: row.phone,
          contact: row.contact,
          item: row.item,
          amount: row.amount,
          intervalMonths: interval,
          lastDate: baseDate,
          lastTime: newLastTime,
          nextDate: newNextDate,
          nextTime: row.nextTime,
          memo: row.memo,
        };

        if (row.isVirtual) {
          setRecords((prev) => [...prev, renewed]);
        } else {
          setRecords((prev) => prev.map((r) => (r.id === row.id ? renewed : r)));
        }

        if (row.clientMasterId) {
          setClients((prev) =>
            prev.map((c) =>
              c.id === row.clientMasterId
                ? {
                    ...c,
                    intervalMonths: interval,
                    lastDate: baseDate,
                    lastTime: newLastTime,
                    nextDate: newNextDate,
                  }
                : c
            )
          );
        }

        showToast({
          text: `「${row.clientName}」の次回予定を ${formatDateForDisplay(newNextDate)} に更新しました。`,
          tone: 'success',
          onUndo: () => {
            setRecords(prevRecords);
            setClients(prevClients);
          },
        });
      },
    });
  };

  const requestDeleteRecord = (row: ScheduleRow) => {
    if (row.isVirtual) {
      const targetClientId = row.clientMasterId || row.id.replace('virtual-', '');
      setConfirmDialog({
        title: '未実施の顧客データを削除しますか？',
        message: `「${row.clientName}」は測定実績が未登録の初期データです。\n顧客名簿からも削除されます。`,
        confirmLabel: '顧客名簿から削除',
        tone: 'danger',
        onConfirm: () => {
          const prevClients = clients;
          setClients((prev) => prev.filter((c) => c.id !== targetClientId));
          showToast({
            text: `「${row.clientName}」を削除しました。`,
            onUndo: () => setClients(prevClients),
          });
        },
      });
      return;
    }

    setConfirmDialog({
      title: '測定記録を削除しますか？',
      message: `「${row.clientName}（${row.location || '場所未設定'}）」の測定記録を削除します。`,
      confirmLabel: '削除する',
      tone: 'danger',
      onConfirm: () => {
        const prevRecords = records;
        const prevClients = clients;
        const remaining = records.filter((r) => r.id !== row.id);
        setRecords(remaining);

        // Clear dates on master client if no records remain for this client so ghost schedules don't reappear
        const hasRemaining = remaining.some((r) =>
          row.clientMasterId
            ? r.clientMasterId === row.clientMasterId
            : r.clientName === row.clientName &&
              r.type === row.type &&
              r.location === row.location
        );
        if (!hasRemaining) {
          setClients((prev) =>
            prev.map((c) => {
              const isMatch = row.clientMasterId
                ? c.id === row.clientMasterId
                : c.clientName === row.clientName &&
                  c.type === row.type &&
                  c.location === row.location;
              return isMatch ? { ...c, lastDate: '', nextDate: '', lastTime: '', nextTime: '' } : c;
            })
          );
        }

        showToast({
          text: `「${row.clientName}」の測定記録を削除しました。`,
          onUndo: () => {
            setRecords(prevRecords);
            setClients(prevClients);
          },
        });
      },
    });
  };

  // --- Print & CSV Export ---
  const handlePrint = () => {
    window.print();
  };

  const handleImportCsv = (rows: ParsedCsvClientRow[], mode: CsvImportMode) => {
    const prevClients = clients;
    const prevRecords = records;

    if (mode === 'replace') {
      const nextClients: ClientRecord[] = [];
      const nextRecords: WorkRecord[] = [];

      for (const row of rows) {
        const clientIdKey = generateId('c_');
        nextClients.push({
          id: clientIdKey,
          type: row.type,
          clientId: row.clientId,
          clientName: row.clientName,
          location: row.location,
          phone: row.phone,
          contact: row.contact,
          item: row.item,
          amount: row.amount,
          intervalMonths: row.intervalMonths,
          lastDate: row.lastDate,
          lastTime: row.lastTime,
          nextDate: row.nextDate,
          nextTime: row.nextTime,
          memo: row.memo,
        });

        if (row.lastDate || row.nextDate) {
          nextRecords.push({
            id: generateId('r_'),
            clientMasterId: clientIdKey,
            type: row.type,
            clientId: row.clientId,
            clientName: row.clientName,
            location: row.location,
            phone: row.phone,
            contact: row.contact,
            lastDate: row.lastDate,
            lastTime: row.lastTime,
            nextDate: row.nextDate,
            nextTime: row.nextTime,
            item: row.item,
            amount: row.amount,
            intervalMonths: row.intervalMonths,
            memo: row.memo,
          });
        }
      }

      setClients(nextClients);
      setRecords(nextRecords);
      showToast({
        text: `CSVから ${nextClients.length} 件を読み込み、既存データを置き換えました。`,
        tone: 'success',
        onUndo: () => {
          setClients(prevClients);
          setRecords(prevRecords);
        },
      });
      return;
    }

    // Merge mode: update matching (clientName + type + location) or append new
    const updatedClients = [...clients];
    const updatedRecords = [...records];
    let addedCount = 0;
    let updatedCount = 0;

    for (const row of rows) {
      const matchIdx = updatedClients.findIndex(
        (c) =>
          c.clientName.trim() === row.clientName &&
          c.type === row.type &&
          c.location.trim() === row.location
      );

      let targetClient: ClientRecord;
      if (matchIdx >= 0) {
        const existing = updatedClients[matchIdx];
        targetClient = {
          ...existing,
          clientId: row.clientId || existing.clientId,
          phone: row.phone || existing.phone,
          contact: row.contact || existing.contact,
          item: row.item || existing.item,
          amount: row.amount !== '' ? row.amount : existing.amount,
          intervalMonths: row.intervalMonths ?? existing.intervalMonths,
          lastDate: row.lastDate || existing.lastDate || '',
          lastTime: row.lastTime || existing.lastTime || '',
          nextDate: row.nextDate || existing.nextDate || '',
          nextTime: row.nextTime || existing.nextTime || '',
          memo: row.memo !== '' ? row.memo : existing.memo || '',
        };
        updatedClients[matchIdx] = targetClient;
        updatedCount += 1;
      } else {
        targetClient = {
          id: generateId('c_'),
          type: row.type,
          clientId: row.clientId,
          clientName: row.clientName,
          location: row.location,
          phone: row.phone,
          contact: row.contact,
          item: row.item,
          amount: row.amount,
          intervalMonths: row.intervalMonths,
          lastDate: row.lastDate,
          lastTime: row.lastTime,
          nextDate: row.nextDate,
          nextTime: row.nextTime,
          memo: row.memo,
        };
        updatedClients.push(targetClient);
        addedCount += 1;
      }

      if (row.lastDate || row.nextDate) {
        const relatedIndices = updatedRecords
          .map((r, idx) => (isRecordLinkedToClient(r, targetClient) ? idx : -1))
          .filter((idx) => idx >= 0);

        if (relatedIndices.length > 0) {
          // Update the latest linked record
          const latestIdx = relatedIndices.reduce((bestIdx, idx) =>
            updatedRecords[idx].lastDate >= updatedRecords[bestIdx].lastDate ? idx : bestIdx
          );
          const cur = updatedRecords[latestIdx];
          updatedRecords[latestIdx] = {
            ...cur,
            clientMasterId: targetClient.id,
            clientId: targetClient.clientId,
            phone: targetClient.phone,
            contact: targetClient.contact,
            item: targetClient.item,
            amount: targetClient.amount,
            intervalMonths: targetClient.intervalMonths ?? cur.intervalMonths,
            lastDate: row.lastDate || cur.lastDate,
            lastTime: row.lastTime || cur.lastTime,
            nextDate: row.nextDate || cur.nextDate,
            nextTime: row.nextTime || cur.nextTime,
            memo: row.memo !== '' ? row.memo : cur.memo,
          };
        } else {
          updatedRecords.push({
            id: generateId('r_'),
            clientMasterId: targetClient.id,
            type: targetClient.type,
            clientId: targetClient.clientId,
            clientName: targetClient.clientName,
            location: targetClient.location,
            phone: targetClient.phone,
            contact: targetClient.contact,
            lastDate: row.lastDate,
            lastTime: row.lastTime,
            nextDate: row.nextDate,
            nextTime: row.nextTime,
            item: targetClient.item,
            amount: targetClient.amount,
            intervalMonths: targetClient.intervalMonths,
            memo: targetClient.memo || '',
          });
        }
      }
    }

    setClients(updatedClients);
    setRecords(updatedRecords);
    showToast({
      text: `CSVを取り込みました（新規 ${addedCount} 件・更新 ${updatedCount} 件）。`,
      tone: 'success',
      onUndo: () => {
        setClients(prevClients);
        setRecords(prevRecords);
      },
    });
  };

  const handleExportCsv = () => {
    const dateStamp = todayStr.replace(/-/g, '');
    if (activeTab === '顧客名簿') {
      downloadCsvFile(
        `顧客名簿_${dateStamp}.csv`,
        CLIENT_CSV_HEADERS,
        buildClientExportRows(sortedClients)
      );
      showToast({ text: `顧客名簿 ${sortedClients.length} 件をCSV出力しました。` });
      return;
    }

    downloadCsvFile(
      `${activeTab}_${filterMonth || dateStamp}.csv`,
      CLIENT_CSV_HEADERS,
      sortedScheduleRows.map((r) => [
        r.type,
        r.clientId,
        r.clientName,
        r.location,
        String(resolveIntervalMonths(r.intervalMonths, r.type)),
        formatDateForDisplay(r.lastDate),
        r.lastTime,
        formatDateForDisplay(r.effectiveNextDate),
        r.nextTime,
        r.contact,
        r.phone,
        r.item,
        r.amount,
        r.memo,
      ])
    );
    showToast({ text: `${sortedScheduleRows.length} 件のデータをCSV出力しました。` });
  };

  const currentTabMeta = NAV_TABS.find((t) => t.key === activeTab) ?? NAV_TABS[0];
  const hasActiveScheduleFilters =
    Boolean(searchTerm.trim()) ||
    (activeTab === '次回予定' && Boolean(filterMonth)) ||
    overdueMode !== 'all';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar: strict 3-zone contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 print:hidden">
        <div className="max-w-[1400px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            環境測定・マスク管理
          </div>

          <nav
            aria-label="メインナビゲーション"
            className="flex items-center gap-6 overflow-x-auto h-full"
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleTabChange(tab.key)}
                  className={`relative h-full inline-flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:text-blue-700 ${
                    isActive
                      ? 'text-blue-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              印刷する
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto px-6 py-6 print:p-0">
        {/* Print-only report header */}
        <div className="hidden print:block mb-5 pb-3 border-b-2 border-slate-900">
          <div className="flex items-baseline justify-between">
            <h1 className="text-xl font-bold text-black">{currentTabMeta.printTitle}</h1>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              出力日: {formatDateForDisplay(todayStr)}
            </span>
          </div>
          {activeTab === '次回予定' && filterMonth && overdueMode !== 'only' && (
            <p className="mt-1 text-sm font-medium">
              抽出対象月: {formatYearMonthLabel(filterMonth)}
              {overdueMode === 'all' ? '（予定超過を含む）' : '（予定超過を除外）'}
            </p>
          )}
          {activeTab === '次回予定' && overdueMode === 'only' && (
            <p className="mt-1 text-sm font-bold text-red-700">測定予定日 超過リスト</p>
          )}
        </div>

        {/* Workspace Header & Contextual Summary */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5 print:hidden">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {currentTabMeta.printTitle}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
              {activeTab === '顧客名簿' ? (
                <>
                  <span>表示 {sortedClients.length} 件</span>
                  <span aria-hidden="true">·</span>
                  <span>環境 {clientTypeCounts.env}</span>
                  <span aria-hidden="true">·</span>
                  <span>マスク {clientTypeCounts.mask}</span>
                  {searchTerm && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>全 {clients.length} 件中</span>
                    </>
                  )}
                </>
              ) : (
                <>
                  <span>表示 {sortedScheduleRows.length} 件</span>
                  <span aria-hidden="true">·</span>
                  <span className={overdueCount > 0 ? 'text-red-700 font-semibold' : ''}>
                    予定超過 {overdueCount} 件
                  </span>
                  {activeTab === '次回予定' && filterMonth && overdueMode === 'all' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans">
                        {formatYearMonthLabel(filterMonth)}分 + 超過分を表示中
                      </span>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsCsvModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-slate-500" />
              CSV読み込み
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-slate-500" />
              CSV出力
            </button>

            {activeTab === '顧客名簿' ? (
              <button
                type="button"
                onClick={openNewClientModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                新規顧客の登録
              </button>
            ) : (
              <button
                type="button"
                onClick={openNewRecordModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                作業日程の登録
              </button>
            )}
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="flex flex-wrap items-center gap-3 mb-4 print:hidden">
          <div className="relative flex-1 min-w-[240px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                activeTab === '顧客名簿'
                  ? '顧客名・番号・測定場所・担当者で検索...'
                  : '顧客名・番号・場所・項目・メモで検索...'
              }
              className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="検索語をクリア"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {activeTab === '次回予定' && (
            <div className="inline-flex items-center gap-2 bg-white px-3 py-1.5 rounded-md border border-slate-300 text-sm">
              <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
              <label htmlFor="filter-month" className="text-xs font-medium text-slate-600 whitespace-nowrap">
                対象月
              </label>
              <input
                id="filter-month"
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="text-sm font-mono tabular-nums text-slate-900 border-none focus:outline-none bg-transparent cursor-pointer"
              />
              {filterMonth && (
                <button
                  type="button"
                  onClick={() => setFilterMonth('')}
                  className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap ml-1"
                >
                  全件
                </button>
              )}
            </div>
          )}

          {activeTab !== '顧客名簿' && (
            <div
              role="group"
              aria-label="超過フィルター"
              className="inline-flex items-center p-1 bg-slate-200/70 rounded-md gap-0.5"
            >
              <button
                type="button"
                onClick={() => setOverdueMode('all')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  overdueMode === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                すべて
              </button>
              {activeTab === '次回予定' && (
                <button
                  type="button"
                  onClick={() => setOverdueMode('only')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap font-mono tabular-nums ${
                    overdueMode === 'only'
                      ? 'bg-white text-red-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className="font-sans">超過のみ</span>
                  {overdueCount > 0 ? ` (${overdueCount})` : ''}
                </button>
              )}
              <button
                type="button"
                onClick={() => setOverdueMode('hide')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  overdueMode === 'hide'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                超過を非表示
              </button>
            </div>
          )}
        </div>

        {/* Main Data Grid */}
        {activeTab === '顧客名簿' ? (
          <ClientTable
            clients={sortedClients}
            sortConfig={clientSortConfig}
            onRequestSort={handleRequestClientSort}
            onEdit={openEditClientModal}
            onDelete={requestDeleteClient}
            onChangeInterval={handleChangeClientInterval}
            onCreateNew={openNewClientModal}
            hasSearch={Boolean(searchTerm.trim())}
            onResetSearch={() => setSearchTerm('')}
          />
        ) : (
          <ScheduleTable
            activeTab={activeTab}
            rows={sortedScheduleRows}
            todayStr={todayStr}
            sortConfig={recordSortConfig}
            onRequestSort={handleRequestRecordSort}
            onEdit={openEditRecordModal}
            onQuickRenew={requestQuickRenew}
            onCopy={openCopyRecordModal}
            onDelete={requestDeleteRecord}
            onCreateNew={openNewRecordModal}
            hasActiveFilters={hasActiveScheduleFilters}
            onResetFilters={() => {
              setSearchTerm('');
              setFilterMonth('');
              setOverdueMode('all');
            }}
          />
        )}
      </main>

      <ClientModal
        isOpen={clientModalValues !== null}
        initialValues={clientModalValues}
        existingClients={clients}
        onClose={() => setClientModalValues(null)}
        onSave={handleSaveClient}
      />

      <RecordModal
        isOpen={recordModalValues !== null}
        initialValues={recordModalValues}
        clients={clients}
        existingRecords={records}
        onClose={() => setRecordModalValues(null)}
        onSave={handleSaveRecord}
      />

      <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />

      <CsvImportModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        onImport={handleImportCsv}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
