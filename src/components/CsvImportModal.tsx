import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { formatDateForDisplay } from '../utils/dateUtils';
import {
  LEGACY_HTML_EXPORT_SNIPPET,
  downloadClientCsvTemplate,
  parseClientsCsvBuffer,
  parseClientsCsvText,
  type CsvParseResult,
  type ParsedCsvClientRow,
} from '../utils/csvUtils';

export type CsvImportMode = 'merge' | 'replace';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (rows: ParsedCsvClientRow[], mode: CsvImportMode) => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
}) => {
  const [activeView, setActiveView] = useState<'file' | 'paste' | 'migrate'>('file');
  const [fileName, setFileName] = useState('');
  const [pastedCsv, setPastedCsv] = useState('');
  const [parseResult, setParseResult] = useState<CsvParseResult | null>(null);
  const [importMode, setImportMode] = useState<CsvImportMode>('merge');
  const [isDragging, setIsDragging] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'selected'>('idle');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const snippetRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setFileName('');
      setPastedCsv('');
      setParseResult(null);
      setImportMode('merge');
      setIsDragging(false);
      setCopyStatus('idle');
      setActiveView('file');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const processFile = async (file: File) => {
    setFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const result = parseClientsCsvBuffer(buffer);
      setParseResult(result);
    } catch {
      setParseResult({
        rows: [],
        skippedRows: [],
        detectedEncoding: 'UTF-8',
        error: 'ファイルの読み込みに失敗しました。CSVファイルを選択してください。',
      });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handlePasteTextChange = (val: string) => {
    setPastedCsv(val);
    if (!val.trim()) {
      setParseResult(null);
      return;
    }
    setParseResult(parseClientsCsvText(val, 'UTF-8'));
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(LEGACY_HTML_EXPORT_SNIPPET);
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 2500);
      return;
    } catch {
      // Fallback: select visible textarea so Ctrl+C is always guaranteed even inside sandboxed iframes
    }

    if (snippetRef.current) {
      snippetRef.current.focus();
      snippetRef.current.select();
      const ok = document.execCommand('copy');
      setCopyStatus(ok ? 'copied' : 'selected');
      window.setTimeout(() => setCopyStatus('idle'), 3500);
    }
  };

  const canImport =
    activeView !== 'migrate' &&
    Boolean(parseResult && !parseResult.error && parseResult.rows.length > 0);

  return (
    <div
      className="fixed inset-0 bg-slate-900/45 flex items-center justify-center p-4 z-50 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-white">
          <h2 id="csv-import-title" className="text-lg font-semibold text-slate-900">
            CSVデータ読み込み・移行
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

        {/* Mode switch inside modal */}
        <div className="px-6 pt-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1 mb-3">
            <button
              type="button"
              onClick={() => {
                setActiveView('file');
                setParseResult(null);
                setFileName('');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeView === 'file'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              CSVファイル選択
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('paste');
                setParseResult(pastedCsv.trim() ? parseClientsCsvText(pastedCsv, 'UTF-8') : null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeView === 'paste'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              CSVテキスト貼り付け
            </button>
            <button
              type="button"
              onClick={() => setActiveView('migrate')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeView === 'migrate'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              旧HTMLからCSV出力する手順
            </button>
          </div>

          <button
            type="button"
            onClick={downloadClientCsvTemplate}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline mb-3 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            サンプルCSVを取得
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {activeView === 'file' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-lg p-7 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/60'
                  : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <Upload className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-800">
                CSVファイルをドラッグ＆ドロップ、またはクリックして選択
              </p>
              <p className="text-xs text-slate-500 mt-1">
                UTF-8 / Shift_JIS（Excel保存形式）自動判別対応 · 顧客名簿と作業日程をまとめて取り込みます
              </p>
              {fileName && (
                <p className="mt-3 text-xs font-mono text-blue-700 inline-flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4" />
                  {fileName}
                </p>
              )}
            </div>
          )}

          {activeView === 'paste' && (
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <ClipboardPaste className="w-4 h-4 text-slate-500" />
                コピーしたCSVテキストをそのまま貼り付け（Ctrl+V）
              </label>
              <textarea
                value={pastedCsv}
                onChange={(e) => handlePasteTextChange(e.target.value)}
                rows={6}
                placeholder={'種別,依頼者NO.,顧客名,測定場所,...\n環境測定,12343,阿蘇医療センター,中央材料室,...'}
                className="w-full p-3 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
              />
            </div>
          )}

          {activeView !== 'migrate' && parseResult?.error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md flex items-start gap-2 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{parseResult.error}</p>
            </div>
          )}

          {activeView !== 'migrate' && parseResult && !parseResult.error && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                  <span className="font-sans font-semibold text-slate-900">
                    読み込み対象 {parseResult.rows.length} 件
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>文字コード: {parseResult.detectedEncoding}</span>
                  {parseResult.skippedRows.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700">
                        スキップ {parseResult.skippedRows.length} 行
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800 font-medium">
                    <input
                      type="radio"
                      name="csvImportMode"
                      checked={importMode === 'merge'}
                      onChange={() => setImportMode('merge')}
                      className="text-blue-700 focus:ring-blue-600"
                    />
                    追加・更新（推奨）
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800 font-medium">
                    <input
                      type="radio"
                      name="csvImportMode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="text-red-600 focus:ring-red-600"
                    />
                    既存データを全置換
                  </label>
                </div>
              </div>

              {importMode === 'replace' && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3.5 py-2">
                  全置換を選ぶと、現在の顧客名簿と作業日程がCSVの内容で上書きされます（取り込み直後は「元に戻す」で復元可能です）。
                </p>
              )}

              <div>
                <p className="text-xs font-medium text-slate-500 mb-2">
                  取り込みプレビュー（先頭 {Math.min(parseResult.rows.length, 6)} 件）
                </p>
                <div className="border border-slate-200 rounded-md overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-2.5 py-2 font-semibold whitespace-nowrap">種別</th>
                        <th className="px-2.5 py-2 font-semibold whitespace-nowrap">NO.</th>
                        <th className="px-2.5 py-2 font-semibold">顧客名</th>
                        <th className="px-2.5 py-2 font-semibold">測定場所</th>
                        <th className="px-2.5 py-2 font-semibold whitespace-nowrap">前回測定</th>
                        <th className="px-2.5 py-2 font-semibold whitespace-nowrap">次回予定</th>
                        <th className="px-2.5 py-2 font-semibold text-right whitespace-nowrap">金額</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parseResult.rows.slice(0, 6).map((row) => (
                        <tr key={row.rowNumber}>
                          <td className="px-2.5 py-1.5 whitespace-nowrap">
                            <span
                              className={
                                row.type === '環境測定'
                                  ? 'text-blue-700 font-medium'
                                  : 'text-emerald-700 font-medium'
                              }
                            >
                              {row.type === '環境測定' ? '環境' : 'マスク'}
                            </span>
                          </td>
                          <td className="px-2.5 py-1.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {row.clientId || '-'}
                          </td>
                          <td className="px-2.5 py-1.5 font-medium text-slate-900">
                            {row.clientName}
                          </td>
                          <td className="px-2.5 py-1.5 text-slate-600">
                            {row.location || '-'}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {formatDateForDisplay(row.lastDate) || '-'}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono tabular-nums text-blue-700 font-medium whitespace-nowrap">
                            {formatDateForDisplay(row.nextDate) || '-'}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono tabular-nums text-right text-slate-700 whitespace-nowrap">
                            {row.amount ? Number(row.amount).toLocaleString() : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {parseResult.rows.length > 6 && (
                  <p className="text-xs text-slate-400 mt-1.5 text-right font-mono tabular-nums">
                    ほか {parseResult.rows.length - 6} 件
                  </p>
                )}
              </div>
            </div>
          )}

          {activeView === 'migrate' && (
            <div className="space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">
                旧HTMLのコンソールで下のコードを実行すると、自動ダウンロードに加えて旧HTMLの画面右上に「CSVをダウンロード」「CSVをコピー」ボタンが表示されます。
              </p>

              <ol className="space-y-2 text-sm text-slate-800 list-decimal list-inside bg-slate-50 border border-slate-200 rounded-md p-4">
                <li>下のコードをコピーします（うまくコピーできない場合は枠内をクリックして <kbd className="px-1.5 py-0.5 text-xs font-mono bg-white border border-slate-300 rounded">Ctrl+A</kbd> → <kbd className="px-1.5 py-0.5 text-xs font-mono bg-white border border-slate-300 rounded">Ctrl+C</kbd>）。</li>
                <li>旧HTMLの「Console」欄にある <kbd className="px-1.5 py-0.5 text-xs font-mono bg-white border border-slate-300 rounded">&gt;</kbd> の右をクリックし、<kbd className="px-1.5 py-0.5 text-xs font-mono bg-white border border-slate-300 rounded">Ctrl+V</kbd> → <kbd className="px-1.5 py-0.5 text-xs font-mono bg-white border border-slate-300 rounded">Enter</kbd> を押します（警告が出た場合は半角で <span className="font-mono text-xs bg-white px-1 py-0.5 border border-slate-300 rounded">allow pasting</span> と入力して Enter 後に再貼り付け）。</li>
                <li>旧HTMLの右上に表示される「CSVをダウンロード」または「CSVをコピー」を使い、左のタブから取り込みます。</li>
              </ol>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600">
                    旧HTMLコンソール用 CSV出力コード
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySnippet}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors"
                  >
                    {copyStatus === 'copied' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        コピーしました
                      </>
                    ) : copyStatus === 'selected' ? (
                      <span>全選択しました（Ctrl+C を押してください）</span>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        コードをコピー
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  ref={snippetRef}
                  readOnly
                  value={LEGACY_HTML_EXPORT_SNIPPET}
                  onFocus={(e) => e.target.select()}
                  rows={7}
                  className="w-full p-3 bg-slate-900 text-slate-200 rounded-md text-[11px] font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            閉じる
          </button>
          {activeView !== 'migrate' && (
            <button
              type="button"
              disabled={!canImport}
              onClick={() => {
                if (canImport && parseResult) {
                  onImport(parseResult.rows, importMode);
                  onClose();
                }
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md transition-colors"
            >
              <Upload className="w-4 h-4" />
              {canImport ? `${parseResult?.rows.length} 件を取り込む` : 'CSVを取り込む'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
