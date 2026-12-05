import React, { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateForDisplay, normalizeDateStr } from '../utils/dateUtils';

interface CustomDateInputProps {
  value: string;
  onChange: (normalizedYmd: string) => void;
  className?: string;
  placeholder?: string;
  id?: string;
}

export const CustomDateInput: React.FC<CustomDateInputProps> = ({
  value,
  onChange,
  className = '',
  placeholder = '例: 20260512',
  id,
}) => {
  const [displayValue, setDisplayValue] = useState<string>(() => formatDateForDisplay(value));
  const [invalidHint, setInvalidHint] = useState<boolean>(false);

  useEffect(() => {
    setDisplayValue(formatDateForDisplay(value));
    setInvalidHint(false);
  }, [value]);

  const commitValue = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setInvalidHint(false);
      onChange('');
      setDisplayValue('');
      return;
    }
    const normalized = normalizeDateStr(trimmed);
    if (normalized) {
      setInvalidHint(false);
      onChange(normalized);
      setDisplayValue(formatDateForDisplay(normalized));
    } else {
      setInvalidHint(true);
      setDisplayValue(formatDateForDisplay(value));
    }
  };

  return (
    <div className="space-y-1">
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={displayValue}
          onChange={(e) => {
            setDisplayValue(e.target.value);
            if (invalidHint) setInvalidHint(false);
          }}
          onBlur={(e) => commitValue(e.target.value)}
          className={`${className} pr-9 font-mono tabular-nums`}
          placeholder={placeholder}
          aria-invalid={invalidHint}
        />
        <div
          className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded hover:bg-slate-100 transition-colors"
          title="カレンダーから選択"
        >
          <input
            type="date"
            value={value ? normalizeDateStr(value) : ''}
            onChange={(e) => {
              setInvalidHint(false);
              onChange(e.target.value);
            }}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            tabIndex={-1}
            aria-label="カレンダーから日付を選択"
          />
          <Calendar className="w-4 h-4 text-slate-400 pointer-events-none" />
        </div>
      </div>
      {invalidHint && (
        <p className="text-[11px] text-red-600">
          存在しない日付のため元に戻しました（例: 2026/5/12 または 20260512）
        </p>
      )}
    </div>
  );
};
