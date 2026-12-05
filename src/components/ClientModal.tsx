import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { ClientRecord, MeasurementType } from '../types';
import {
  calcNextDate,
  getDefaultIntervalMonths,
  normalizeDateStr,
  resolveIntervalMonths,
  sanitizeIntervalMonths,
} from '../utils/dateUtils';
import { sanitizeAmount } from '../utils/storage';
import { CustomDateInput } from './CustomDateInput';

export interface ClientFormValues {
  id: string;
  type: MeasurementType;
  clientId: string;
  clientName: string;
  location: string;
  phone: string;
  contact: string;
  item: string;
  amount: string;
  intervalMonths: number;
  lastDate: string;
  lastTime: string;
  nextDate: string;
  nextTime: string;
  memo: string;
}

interface ClientModalProps {
  isOpen: boolean;
  initialValues: ClientFormValues | null;
  existingClients: ClientRecord[];
  onClose: () => void;
  onSave: (values: ClientFormValues) => void;
}

const INTERVAL_PRESETS = [1, 3, 6, 12, 24] as const;

export const ClientModal: React.FC<ClientModalProps> = ({
  isOpen,
  initialValues,
  existingClients,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<ClientFormValues | null>(initialValues);
  const [intervalInput, setIntervalInput] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState(false);

  useEffect(() => {
    setForm(initialValues);
    setIntervalInput(initialValues ? String(initialValues.intervalMonths) : '');
    setErrorMessage('');
    setDuplicateWarning(false);
  }, [initialValues, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !form) return null;

  const applyInterval = (months: number) => {
    setIntervalInput(String(months));
    setForm((prev) =>
      prev
        ? {
            ...prev,
            intervalMonths: months,
            nextDate: prev.lastDate ? calcNextDate(prev.lastDate, prev.type, months) : prev.nextDate,
          }
        : prev
    );
  };

  const handleIntervalTextChange = (raw: string) => {
    setIntervalInput(raw);
    const parsed = sanitizeIntervalMonths(raw);
    if (parsed !== undefined) {
      setForm((prev) =>
        prev
          ? {
              ...prev,
              intervalMonths: parsed,
              nextDate: prev.lastDate
                ? calcNextDate(prev.lastDate, prev.type, parsed)
                : prev.nextDate,
            }
          : prev
      );
    }
  };

  const handleIntervalBlur = () => {
    const resolved = resolveIntervalMonths(sanitizeIntervalMonths(intervalInput), form.type);
    applyInterval(resolved);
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

  const handleSubmit = (allowDuplicate = false) => {
    const trimmedName = form.clientName.trim();
    const trimmedLocation = form.location.trim();

    if (!trimmedName) {
      setErrorMessage('顧客名は必須項目です。');
      return;
    }

    const resolvedInterval = resolveIntervalMonths(sanitizeIntervalMonths(intervalInput), form.type);

    const isDuplicate = existingClients.some(
      (c) =>
        c.id !== form.id &&
        c.clientName.trim() === trimmedName &&
        c.type === form.type &&
        c.location.trim() === trimmedLocation
    );

    if (isDuplicate && !allowDuplicate) {
      setDuplicateWarning(true);
      setErrorMessage('');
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
      intervalMonths: resolvedInterval,
      lastDate: normalizeDateStr(form.lastDate),
      nextDate: normalizeDateStr(form.nextDate),
    });
  };

  const isEdit = Boolean(form.id);
  const defaultMonths = getDefaultIntervalMonths(form.type);

  return (
    <div
      className="fixed inset-0 bg-slate-900/45 flex items-center justify-center p-4 z-50 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleEnterNext}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-white">
          <h2 id="client-modal-title" className="text-lg font-semibold text-slate-900">
            {isEdit ? '顧客情報の編集' : '新規顧客の登録'}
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

          {duplicateWarning && (
            <div className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-md space-y-2.5 text-sm">
              <p className="font-medium">
                「{form.clientName.trim()}」は既に同じ種別・測定場所で名簿に登録されています。重複して保存しますか？
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleSubmit(true)}
                  className="px-3 py-1.5 text-xs font-semibold bg-amber-700 text-white rounded hover:bg-amber-800 transition-colors"
                >
                  重複を許可して保存
                </button>
                <button
                  type="button"
                  onClick={() => setDuplicateWarning(false)}
                  className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 rounded hover:bg-amber-100 transition-colors"
                >
                  戻って修正
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <fieldset>
              <legend className="text-xs font-semibold text-slate-500 mb-2">主な測定種別</legend>
              <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
                {(['環境測定', 'マスク'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setDuplicateWarning(false);
                      setForm((prev) => {
                        if (!prev) return prev;
                        const prevDefault = getDefaultIntervalMonths(prev.type);
                        const nextDefault = getDefaultIntervalMonths(t);
                        const nextInterval =
                          prev.intervalMonths === prevDefault ? nextDefault : prev.intervalMonths;
                        setIntervalInput(String(nextInterval));
                        return {
                          ...prev,
                          type: t,
                          item: t === 'マスク' ? 'マスクフィットテスト' : prev.item,
                          intervalMonths: nextInterval,
                          nextDate: prev.lastDate
                            ? calcNextDate(prev.lastDate, t, nextInterval)
                            : prev.nextDate,
                        };
                      });
                    }}
                    className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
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

            <div>
              <div className="flex items-baseline justify-between mb-2">
                <label htmlFor="client-interval-months" className="text-xs font-semibold text-slate-500">
                  測定周期（次回自動計算）
                </label>
                <span className="text-[11px] text-slate-400">
                  基本: {defaultMonths}ヶ月
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-0.5 bg-slate-100 rounded-md gap-0.5">
                  {INTERVAL_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyInterval(m)}
                      className={`px-2 py-1 text-xs font-mono tabular-nums rounded transition-colors whitespace-nowrap ${
                        form.intervalMonths === m
                          ? 'bg-white text-blue-700 font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m}ヶ月
                    </button>
                  ))}
                </div>
                <div className="inline-flex items-center gap-1">
                  <input
                    id="client-interval-months"
                    type="number"
                    min={1}
                    max={120}
                    value={intervalInput}
                    onChange={(e) => handleIntervalTextChange(e.target.value)}
                    onBlur={handleIntervalBlur}
                    className="w-16 px-2 py-1 text-sm text-right font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
                    aria-label="測定周期（ヶ月）"
                  />
                  <span className="text-xs text-slate-600 whitespace-nowrap">ヶ月ごと</span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-3 border-t border-slate-100">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  顧客名 <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.clientName}
                  onChange={(e) => {
                    setDuplicateWarning(false);
                    setForm({ ...form, clientName: e.target.value });
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-white"
                  placeholder="例: 株式会社サンプル"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">依頼者番号</label>
                <input
                  type="text"
                  value={form.clientId}
                  onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-white font-mono tabular-nums"
                  placeholder="例: 12345"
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
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">電話番号</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-white font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-100">
            <h3 className="text-xs font-semibold text-slate-500">
              基本測定情報（作業日程の初期値）
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">測定場所</label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => {
                    setDuplicateWarning(false);
                    setForm({ ...form, location: e.target.value });
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-white"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-slate-600 mb-1">測定項目</label>
                <input
                  type="text"
                  value={form.item}
                  onChange={(e) => setForm({ ...form, item: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-white"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">基本金額 (円)</label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-white text-right font-mono tabular-nums"
                  placeholder="35000"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-xs font-semibold text-slate-500 mb-3">予定・実績管理（任意）</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">前回測定日</label>
                  <CustomDateInput
                    value={form.lastDate}
                    onChange={(val) =>
                      setForm((prev) =>
                        prev
                          ? {
                              ...prev,
                              lastDate: val,
                              nextDate: calcNextDate(val, prev.type, prev.intervalMonths),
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
                <div>
                  <label className="block text-xs font-medium text-blue-700 mb-1">
                    次回測定日{' '}
                    <span className="font-normal text-slate-400">
                      · {form.intervalMonths}ヶ月後を自動計算 / 修正可
                    </span>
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
            onClick={() => handleSubmit(false)}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            顧客情報を保存
          </button>
        </div>
      </div>
    </div>
  );
};
