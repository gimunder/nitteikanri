import React from 'react';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import type { ClientSortKey, ClientWithLatest, SortConfig } from '../types';
import {
  formatDateForDisplay,
  getDefaultIntervalMonths,
  resolveIntervalMonths,
} from '../utils/dateUtils';
import { SortableHeader } from './SortableHeader';

const INLINE_INTERVAL_OPTIONS = [1, 2, 3, 4, 6, 12, 24] as const;

interface ClientTableProps {
  clients: ClientWithLatest[];
  sortConfig: SortConfig<ClientSortKey>;
  onRequestSort: (key: ClientSortKey) => void;
  onEdit: (client: ClientWithLatest) => void;
  onDelete: (client: ClientWithLatest) => void;
  onChangeInterval: (client: ClientWithLatest, months: number) => void;
  onCreateNew: () => void;
  hasSearch: boolean;
  onResetSearch: () => void;
}

export const ClientTable: React.FC<ClientTableProps> = ({
  clients,
  sortConfig,
  onRequestSort,
  onEdit,
  onDelete,
  onChangeInterval,
  onCreateNew,
  hasSearch,
  onResetSearch,
}) => {
  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-x-auto print:border-none print:rounded-none print:overflow-visible">
      <table className="w-full text-left border-collapse print-table">
        <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200 print:bg-slate-100">
          <tr>
            <SortableHeader
              label="種別"
              sortKey="type"
              currentSort={sortConfig}
              requestSort={onRequestSort}
              className="w-20 whitespace-nowrap"
            />
            <SortableHeader
              label="依頼者NO."
              sortKey="clientId"
              currentSort={sortConfig}
              requestSort={onRequestSort}
              className="w-24 whitespace-nowrap"
            />
            <SortableHeader
              label="顧客名"
              sortKey="clientName"
              currentSort={sortConfig}
              requestSort={onRequestSort}
              className="min-w-[160px]"
            />
            <th className="px-3 py-2.5 font-semibold whitespace-nowrap">測定場所</th>
            <SortableHeader
              label="測定周期"
              sortKey="intervalMonths"
              currentSort={sortConfig}
              requestSort={onRequestSort}
              className="w-28 whitespace-nowrap"
            />
            <SortableHeader
              label="前回測定"
              sortKey="latestLastDate"
              currentSort={sortConfig}
              requestSort={onRequestSort}
              className="w-28 whitespace-nowrap"
            />
            <SortableHeader
              label="次回測定"
              sortKey="latestNextDate"
              currentSort={sortConfig}
              requestSort={onRequestSort}
              className="w-28 whitespace-nowrap"
            />
            <th className="px-3 py-2.5 font-semibold whitespace-nowrap w-28">担当者名</th>
            <th className="px-3 py-2.5 font-semibold whitespace-nowrap w-32">電話番号</th>
            <th className="px-3 py-2.5 font-semibold text-right print:hidden whitespace-nowrap w-24">
              操作
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-sm">
          {clients.length === 0 ? (
            <tr>
              <td colSpan={10} className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-700 mb-1">
                  {hasSearch ? '検索条件に一致する顧客がいません' : '登録されている顧客がいません'}
                </p>
                <p className="text-xs text-slate-500 mb-4">
                  {hasSearch
                    ? '検索語を変更するかクリアして全件を表示してください。'
                    : '顧客名簿に登録すると、作業日程作成時に自動入力できます。'}
                </p>
                {hasSearch ? (
                  <button
                    type="button"
                    onClick={onResetSearch}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                  >
                    検索をクリア
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onCreateNew}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新規顧客を登録
                  </button>
                )}
              </td>
            </tr>
          ) : (
            clients.map((client) => {
              const currentInterval = resolveIntervalMonths(client.intervalMonths, client.type);
              const isCustomInterval = currentInterval !== getDefaultIntervalMonths(client.type);
              const isPreset = (INLINE_INTERVAL_OPTIONS as readonly number[]).includes(
                currentInterval
              );

              return (
                <tr
                  key={client.id}
                  className="hover:bg-slate-50/90 transition-colors print:break-inside-avoid"
                >
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span
                      className={`text-xs font-semibold ${
                        client.type === '環境測定' ? 'text-blue-700' : 'text-emerald-700'
                      }`}
                    >
                      {client.type === '環境測定' ? '環境' : 'マスク'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                    {client.clientId || '-'}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-slate-900">{client.clientName}</td>
                  <td className="px-3 py-2.5 text-slate-700">{client.location || '-'}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <select
                      aria-label={`${client.clientName}の測定周期`}
                      value={String(currentInterval)}
                      onChange={(e) => {
                        if (e.target.value === 'custom') {
                          onEdit(client);
                          return;
                        }
                        const months = Number(e.target.value);
                        if (Number.isFinite(months) && months >= 1) {
                          onChangeInterval(client, months);
                        }
                      }}
                      className={`print:hidden text-xs font-mono tabular-nums px-2 py-1 rounded border bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer transition-colors ${
                        isCustomInterval
                          ? 'border-blue-300 text-blue-800 font-semibold'
                          : 'border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {!isPreset && (
                        <option value={String(currentInterval)}>
                          {currentInterval}ヶ月
                        </option>
                      )}
                      {INLINE_INTERVAL_OPTIONS.map((m) => (
                        <option key={m} value={String(m)}>
                          {m === 12 ? '12ヶ月 (1年)' : m === 24 ? '24ヶ月 (2年)' : `${m}ヶ月`}
                        </option>
                      ))}
                      <option value="custom">自由入力...</option>
                    </select>
                    <span className="hidden print:inline text-xs font-mono tabular-nums">
                      {currentInterval}ヶ月
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-slate-700 font-mono tabular-nums whitespace-nowrap">
                    {formatDateForDisplay(client.latestLastDate) || '-'}
                  </td>
                  <td className="px-3 py-2.5 text-blue-800 font-semibold font-mono tabular-nums whitespace-nowrap">
                    {formatDateForDisplay(client.latestNextDate) || '-'}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">{client.contact || '-'}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
                    {client.phone || '-'}
                  </td>
                  <td className="px-3 py-2.5 text-right print:hidden whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(client)}
                        className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        title="顧客情報を編集"
                        aria-label={`${client.clientName}を編集`}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(client)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                        title="削除"
                        aria-label={`${client.clientName}を削除`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
};
