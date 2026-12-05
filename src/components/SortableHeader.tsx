import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { SortConfig } from '../types';

interface SortableHeaderProps<K extends string> {
  label: string;
  sortKey: K;
  currentSort: SortConfig<K> | null;
  requestSort: (key: K) => void;
  className?: string;
  align?: 'left' | 'right';
}

export function SortableHeader<K extends string>({
  label,
  sortKey,
  currentSort,
  requestSort,
  className = '',
  align = 'left',
}: SortableHeaderProps<K>) {
  const isActive = currentSort?.key === sortKey;
  const direction = isActive ? currentSort.direction : null;
  const ariaSort = direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none';

  return (
    <th aria-sort={ariaSort} className={`px-3 py-2.5 font-semibold select-none ${className}`}>
      <button
        type="button"
        onClick={() => requestSort(sortKey)}
        className={`inline-flex items-center gap-1.5 text-left hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded transition-colors whitespace-nowrap ${
          align === 'right' ? 'flex-row-reverse' : ''
        } ${isActive ? 'text-blue-700' : 'text-slate-600'}`}
      >
        <span>{label}</span>
        {direction === 'asc' ? (
          <ArrowUp className="w-3.5 h-3.5 text-blue-700 shrink-0 print:hidden" />
        ) : direction === 'desc' ? (
          <ArrowDown className="w-3.5 h-3.5 text-blue-700 shrink-0 print:hidden" />
        ) : (
          <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0 print:hidden" />
        )}
      </button>
    </th>
  );
}
