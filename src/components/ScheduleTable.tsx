import React from 'react';
import { Clock, Edit2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { RecordSortKey, ScheduleRow, SortConfig, TabKey } from '../types';
import { formatDateForDisplay } from '../utils/dateUtils';
import { SortableHeader } from './SortableHeader';

interface ScheduleTableProps {
  activeTab: Exclude<TabKey, '顧客名簿'>;
  rows: ScheduleRow[];
  todayStr: string;
  sortConfig: SortConfig<RecordSortKey>;
  onRequestSort: (key: RecordSortKey) => void;
  onEdit: (row: ScheduleRow) => void;
  onQuickRenew: (row: ScheduleRow) => void;
  onCopy: (row: ScheduleRow) => void;
  onDelete: (row: ScheduleRow) => void;
  onCreateNew: () => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export const ScheduleTable: React.FC<ScheduleTableProps> = ({
  activeTab,
  rows,
  todayStr,
  sortConfig,
  onRequestSort,
  onEdit,
  onQuickRenew,
  onCopy,
  onDelete,
  onCreateNew,
  hasActiveFilters,
  onResetFilters,
}) => {
  const isCalendarTab = activeTab === '次回予定';
  const columnCount = isCalendarTab ? 11 : 9;

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-x-auto print:border-none print:rounded-none print:overflow-visible">
      <table className="w-full text-left border-collapse print-table">
        <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200 print:bg-slate-100">
          <tr>
            {isCalendarTab && (
              <SortableHeader
                label="種別"
                sortKey="type"
                currentSort={sortConfig}
                requestSort={onRequestSort}
                className="w-20 whitespace-nowrap"
              />
            )}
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
            <th className="px-3 py-2.5 font-semibold whitespace-nowrap w-32">担当者 / 電話</th>
            <SortableHeader
              label="前回測定"
              sortKey="lastDate"
              currentSort={sortConfig}
              requestSort={onRequestSort}
              className="w-28 whitespace-nowrap"
            />
            <SortableHeader
              label="次回予定"
              sortKey="effectiveNextDate"
              currentSort={sortConfig}
              requestSort={onRequestSort}
              className="w-36 bg-blue-50/40 whitespace-nowrap"
            />
            <SortableHeader
              label="金額(円)"
              sortKey="amount"
              currentSort={sortConfig}
              requestSort={onRequestSort}
              align="right"
              className="w-24 text-right whitespace-nowrap"
            />
            <th className="px-3 py-2.5 font-semibold whitespace-nowrap">測定項目</th>
            {isCalendarTab && (
              <th className="px-3 py-2.5 font-semibold min-w-[200px] max-w-[260px]">
                交渉履歴 / メモ
              </th>
            )}
            <th className="px-3 py-2.5 font-semibold text-right print:hidden whitespace-nowrap w-32">
              操作
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-slate-100 text-sm">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columnCount} className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-700 mb-1">
                  {hasActiveFilters
                    ? '条件に一致する予定データがありません'
                    : '登録されている作業日程がありません'}
                </p>
                <p className="text-xs text-slate-500 mb-4">
                  {hasActiveFilters
                    ? '検索語や対象月・超過フィルターを変更して再度ご確認ください。'
                    : '新しい作業日程を登録すると、次回予定日が自動で算出されます。'}
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                  >
                    フィルターをリセット
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onCreateNew}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    作業日程を登録
                  </button>
                )}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const isOverdue = Boolean(row.effectiveNextDate && row.effectiveNextDate < todayStr);
              const parsedAmount =
                row.amount !== '' && Number.isFinite(Number(row.amount))
                  ? Number(row.amount).toLocaleString()
                  : '-';

              return (
                <tr
                  key={row.id}
                  className={`transition-colors group print:break-inside-avoid ${
                    isOverdue ? 'bg-red-50/60 hover:bg-red-50' : 'hover:bg-slate-50/90'
                  }`}
                >
                  {isCalendarTab && (
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          row.type === '環境測定' ? 'text-blue-700' : 'text-emerald-700'
                        }`}
                      >
                        {row.type === '環境測定' ? '環境' : 'マスク'}
                      </span>
                    </td>
                  )}
                  <td className="px-3 py-2.5 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                    {row.clientId || '-'}
                  </td>
                  <td
                    className={`px-3 py-2.5 font-semibold ${
                      isOverdue ? 'text-red-900' : 'text-slate-900'
                    }`}
                  >
                    {row.clientName}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">{row.location || '-'}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-col leading-snug">
                      <span className="text-slate-800">{row.contact || '-'}</span>
                      {row.phone && (
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          {row.phone}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="flex flex-col font-mono tabular-nums leading-snug">
                      <span className="text-slate-700">
                        {formatDateForDisplay(row.lastDate) || '-'}
                      </span>
                      {row.lastTime && (
                        <span className="text-xs text-slate-400">{row.lastTime}</span>
                      )}
                    </div>
                  </td>
                  <td
                    className={`px-3 py-2.5 whitespace-nowrap ${
                      isOverdue ? 'bg-red-100/40' : 'bg-blue-50/30'
                    }`}
                  >
                    <div className="flex flex-col leading-snug">
                      <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                        <span
                          className={
                            isOverdue
                              ? 'text-red-700 font-semibold'
                              : 'text-blue-800 font-semibold'
                          }
                        >
                          {formatDateForDisplay(row.effectiveNextDate) || '-'}
                        </span>
                        {isOverdue && (
                          <span className="text-[11px] font-sans font-semibold text-red-700">
                            超過
                          </span>
                        )}
                        {!isOverdue && row.isNextDateEstimated && (
                          <span
                            className="text-[11px] font-sans text-slate-400"
                            title="前回測定日から自動算出"
                          >
                            自動
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-xs font-mono tabular-nums inline-flex items-center gap-1 ${
                          isOverdue ? 'text-red-600/80' : 'text-slate-500'
                        }`}
                      >
                        <Clock className="w-3 h-3 shrink-0 print:hidden" />
                        {row.nextTime || '-'}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {parsedAmount}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{row.item || '-'}</td>
                  {isCalendarTab && (
                    <td className="px-3 py-2.5 max-w-[260px]">
                      {row.memo ? (
                        <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed line-clamp-3 group-hover:line-clamp-none">
                          {row.memo}
                        </p>
                      ) : (
                        <span className="text-xs text-slate-300">-</span>
                      )}
                    </td>
                  )}
                  <td className="px-3 py-2.5 text-right print:hidden whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      {isCalendarTab ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onEdit(row)}
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                            title="詳細・メモを編集"
                            aria-label={`${row.clientName}を編集`}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickRenew(row)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 rounded-md border border-emerald-200 transition-colors whitespace-nowrap"
                            title="測定完了として次回予定日を自動更新"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            完了更新
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onEdit(row)}
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                            title="編集"
                            aria-label={`${row.clientName}を編集`}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onCopy(row)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 px-2.5 py-1.5 rounded-md border border-slate-200 transition-colors whitespace-nowrap"
                            title="この顧客情報から新しい記録を追加"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            記録追加
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(row)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                            title="削除"
                            aria-label={`${row.clientName}を削除`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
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
