import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { ClientRecord, MeasurementType, WorkRecord } from '../types';
import {
  calcNextDate,
  getDefaultIntervalMonths,
  normalizeDateStr,
  resolveIntervalMonths,
  sanitizeIntervalMonths,
} from '../utils/dateUtils';
import { matchesSearch } from '../utils/sortAndSearch';
import { sanitizeAmount } from '../utils/storage';
import { CustomDateInput } from './CustomDateInput';

export interface RecordFormValues {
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
  intervalMonths: number;
  memo: string;
}

interface RecordModalProps {
  isOpen: boolean;
  initialValues: RecordFormValues | null;
  clients: ClientRecord[];
  existingRecords: WorkRecord[];
  onClose: () => void;
  onSave: (values: RecordFormValues) => void;
}

export const RecordModal: React.FC<RecordModalProps> = ({
  isOpen,
  initialValues,
  clients,
  existingRecords,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<RecordFormValues | null>(initialValues);
  const [errorMessage, setErrorMessage] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);

  useEffect(() => {
    setForm(initialValues);
    setErrorMessage('');
    setShowSuggestions(false);
    setHighlightIndex(-1);
  }, [initialValues, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showSuggestions) {
          setShowSuggestions(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, showSuggestions]);

  const suggestions = useMemo(() => {
    if (!form || !form.clientName.trim()) return [];
    return clients
      .filter((c) => matchesSearch(form.clientName, [c.clientName, c.clientId, c.location]))
      .slice(0, 8);
  }, [clients, form]);

  if (!isOpen || !form) return null;

  const isEditingExisting = Boolean(form.id && !form.id.startsWith('virtual-'));

  const selectSuggestion = (client: ClientRecord) => {
    const nextType = client.type;
    const nextInterval = resolveIntervalMonths(client.intervalMonths, nextType);
    setForm((prev) => {
      if (!prev) return prev;
      const recalculatedNext =
        nextType !== prev.type || nextInterval !== prev.intervalMonths
          ? calcNextDate(prev.lastDate, nextType, nextInterval)
          : prev.nextDate;
      return {
        ...prev,
        clientMasterId: client.id,
        type: nextType,
        intervalMonths: nextInterval,
        clientId: client.clientId || prev.clientId,
        clientName: client.clientName,
        phone: client.phone || prev.phone,
        contact: client.contact || prev.contact,
        location: client.location || prev.location,
        item: client.item || (nextType === 'マスク' ? 'マスクフィットテスト' : prev.item),
        amount: client.amount !== '' ? client.amount : prev.amount,
        memo: client.memo || prev.memo,
        nextDate: recalculatedNext,
      };
    });
    setShowSuggestions(false);
    setHighlightIndex(-1);
  };

  const handleTypeChange = (newType: MeasurementType) => {
    setForm((prev) => {
      if (!prev) return prev;
      const prevDefault = getDefaultIntervalMonths(prev.type);
      const nextDefault = getDefaultIntervalMonths(newType);
      const nextInterval =
        prev.intervalMonths === prevDefault ? nextDefault : prev.intervalMonths;
      return {
        ...prev,
        type: newType,
        intervalMonths: nextInterval,
        item: newType === 'マスク' ? 'マスクフィットテスト' : prev.item,
        nextDate: calcNextDate(prev.lastDate, newType, nextInterval),
      };
    });
  };

  const handleClientNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === 'Enter' && highlightIndex >= 0) {
      e.preventDefault();
      e.stopPropagation();
      selectSuggestion(suggestions[highlightIndex]);
    }
  };

  const handleEnterNext = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (e.key !== 'Enter' || target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') {
      return;
    }
    e.preventDefault();
    const container = e.currentTarget;
    const focusables = Array.from(
      container.querySelectorAll<HTMLElement>(
        'input:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]):not([tabindex="-1"]), select:not([disabled]):not([tabindex="-1"]), button[data-submit="true"]'
      )
    );
    const idx = focusables.indexOf(target);
    if (idx > -1 && idx < focusables.length - 1) {
      focusables[idx + 1].focus();
    }
  };

  const handleSubmit = () => {
    const trimmedName = form.clientName.trim();
    const trimmedLocation = form.location.trim();
    const normLast = normalizeDateStr(form.lastDate);
    const normNext = normalizeDateStr(form.nextDate);

    if (!trimmedName || !normLast) {
      setErrorMessage('顧客名と正しい前回測定日（例: 2026/05/12）は必須項目です。');
      return;
    }

    const isDuplicate = existingRecords.some(
      (r) =>
        r.id !== form.id &&
        r.clientName.trim() === trimmedName &&
        r.location.trim() === trimmedLocation &&
        r.lastDate === normLast &&
        r.type === form.type
    );

    if (isDuplicate) {
      setErrorMessage('同じ顧客名・測定場所で同日の測定データが既に存在します。');
      return;
    }

    onSave({
      ...form,
      clientName: trimmedName,
      clientId: form.clientId.trim(),
      location: trimmedLocation,
      phone: form.phone.trim(),
      contact: form.contact.trim(),
      item: form.item.trim(),
      amount: sanitizeAmount(form.amount),
      lastDate: normLast,
      nextDate: normNext,
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/45 flex items-center justify-center p-4 z-50 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleEnterNext}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-white">
          <h2 id="record-modal-title" className="text-lg font-semibold text-slate-900">
            {isEditingExisting ? '記録・メモの編集 / 日程更新' : '作業日程の登録'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="閉じる"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto">
          {errorMessage && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-md flex items-start gap-2 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{errorMessage}</p>
            </div>
          )}

          <fieldset>
            <legend className="text-xs font-semibold text-slate-500 mb-2">測定種別</legend>
            <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
              {(['環境測定', 'マスク'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleTypeChange(t)}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    form.type === t
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t === '環境測定' ? '環境測定' : 'マスクフィットテスト'}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="space-y-4 pt-3 border-t border-slate-100">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-500">顧客情報（名簿と連動）</h3>
              <span className="text-xs text-slate-400">
                名簿から選択で自動入力 · 未登録顧客は自動で名簿追加
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 relative">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  顧客名 <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.clientName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm({ ...form, clientName: val, clientMasterId: undefined });
                    setShowSuggestions(val.trim().length > 0);
                    setHighlightIndex(-1);
                  }}
                  onFocus={() => {
                    if (form.clientName.trim().length > 0) setShowSuggestions(true);
                  }}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
                  onKeyDown={handleClientNameKeyDown}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
                  placeholder="入力して名簿から検索..."
                  autoComplete="off"
                />
                {showSuggestions && suggestions.length > 0 && (
                  <ul
                    role="listbox"
                    className="absolute z-30 w-full bg-white border border-slate-200 rounded-md shadow-lg mt-1 max-h-52 overflow-y-auto divide-y divide-slate-100"
                  >
                    {suggestions.map((c, idx) => (
                      <li
                        key={c.id}
                        role="option"
                        aria-selected={idx === highlightIndex}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectSuggestion(c);
                        }}
                        className={`px-3 py-2 cursor-pointer text-sm flex justify-between items-center gap-2 ${
                          idx === highlightIndex ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-medium text-slate-900">{c.clientName}</span>
                          {c.location && (
                            <span className="text-xs text-slate-500 ml-1.5">{c.location}</span>
                          )}
                        </div>
                        <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
                          {c.type === '環境測定' ? '環境' : 'マスク'}
                          {c.clientId ? ` · #${c.clientId}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">依頼者番号</label>
                <input
                  type="text"
                  value={form.clientId}
                  onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">担当者名</label>
                <input
                  type="text"
                  value={form.contact}
                  onChange={(e) => setForm({ ...form, contact: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">電話番号</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-slate-100">
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-600 mb-1">測定場所</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
              />
            </div>
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-600 mb-1">測定項目</label>
              <input
                type="text"
                value={form.item}
                onChange={(e) => setForm({ ...form, item: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-600 mb-1">金額 (円)</label>
              <input
                type="number"
                min={0}
                step={100}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white text-right font-mono tabular-nums"
                placeholder="35000"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-600">前回実施した日時</h3>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  測定日 <span className="text-red-600">*</span>
                </label>
                <CustomDateInput
                  value={form.lastDate}
                  onChange={(newDate) =>
                    setForm((prev) =>
                      prev
                        ? {
                            ...prev,
                            lastDate: newDate,
                            nextDate: calcNextDate(newDate, prev.type, prev.intervalMonths),
                          }
                        : prev
                    )
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">開始時間</label>
                <input
                  type="time"
                  value={form.lastTime}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => (prev ? { ...prev, lastTime: val, nextTime: val } : prev));
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-blue-700">次回予定する日時</h3>
                <label className="inline-flex items-center gap-1 text-xs text-slate-600">
                  <span>周期</span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={form.intervalMonths}
                    onChange={(e) => {
                      const parsed = sanitizeIntervalMonths(e.target.value);
                      if (parsed !== undefined) {
                        setForm((prev) =>
                          prev
                            ? {
                                ...prev,
                                intervalMonths: parsed,
                                nextDate: calcNextDate(prev.lastDate, prev.type, parsed),
                              }
                            : prev
                        );
                      }
                    }}
                    className="w-14 px-1.5 py-0.5 text-xs text-right font-mono tabular-nums border border-blue-200 rounded bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <span>ヶ月</span>
                </label>
              </div>
              <div>
                <label className="block text-xs font-medium text-blue-700 mb-1">
                  次回予定日 <span className="font-normal text-slate-400">· 自動計算 / 修正可</span>
                </label>
                <CustomDateInput
                  value={form.nextDate}
                  onChange={(val) => setForm({ ...form, nextDate: val })}
                  className="w-full px-3 py-2 text-sm border border-blue-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-blue-50/30"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-blue-700 mb-1">予定時間</label>
                <input
                  type="time"
                  value={form.nextTime}
                  onChange={(e) => setForm({ ...form, nextTime: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-blue-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-blue-50/30 font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">交渉履歴 / メモ</label>
            <textarea
              value={form.memo}
              onChange={(e) => setForm({ ...form, memo: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
              placeholder="例: 次回は測定の1ヶ月前に電話連絡を希望。"
            />
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            キャンセル
          </button>
          <button
            type="button"
            data-submit="true"
            onClick={handleSubmit}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            日程を保存
          </button>
        </div>
      </div>
    </div>
  );
};
