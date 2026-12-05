export type MeasurementType = '環境測定' | 'マスク';

export type TabKey = '次回予定' | '環境測定' | 'マスク' | '顧客名簿';

export type SortDirection = 'asc' | 'desc';

export interface SortConfig<K extends string = string> {
  key: K;
  direction: SortDirection;
}

export interface ClientRecord {
  id: string;
  type: MeasurementType;
  clientId: string;
  clientName: string;
  location: string;
  phone: string;
  contact: string;
  item: string;
  amount: string;
  /** Custom measurement cycle in months (defaults to 6 for 環境測定, 12 for マスク) */
  intervalMonths?: number;
  lastDate?: string;
  lastTime?: string;
  nextDate?: string;
  nextTime?: string;
  memo?: string;
}

export interface WorkRecord {
  id: string;
  clientMasterId?: string;
  type: MeasurementType;
  clientId: string;
  clientName: string;
  location: string;
  phone: string;
  contact: string;
  lastDate: string;
  lastTime: string;
  nextDate: string;
  nextTime: string;
  item: string;
  amount: string;
  intervalMonths?: number;
  memo: string;
}

export interface ScheduleRow extends WorkRecord {
  /** Resolved next date (explicit nextDate or auto-calculated from lastDate) */
  effectiveNextDate: string;
  /** True when effectiveNextDate was auto-calculated because nextDate was empty */
  isNextDateEstimated: boolean;
  /** YYYY-MM key derived from effectiveNextDate */
  nextMonth: string | null;
  /** True when synthesized from a client master without an explicit work record yet */
  isVirtual: boolean;
}

export interface ClientWithLatest extends ClientRecord {
  latestLastDate: string;
  latestNextDate: string;
  latestLastTime: string;
  latestNextTime: string;
  latestMemo: string;
  recordCount: number;
}

export type ClientSortKey =
  | 'type'
  | 'clientId'
  | 'clientName'
  | 'intervalMonths'
  | 'latestLastDate'
  | 'latestNextDate';

export type RecordSortKey =
  | 'type'
  | 'clientId'
  | 'clientName'
  | 'lastDate'
  | 'effectiveNextDate'
  | 'amount';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'success' | 'warning';
  undoLabel?: string;
  onUndo?: () => void;
}
