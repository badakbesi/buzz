import React from 'react';
import { FileText, CheckCircle2, XCircle, X, Download, Zap } from 'lucide-react';
import { P2PTransfer, Language } from '../types';
import { TRANSLATIONS } from '../i18n';

interface P2PTransferCardProps {
  transfer: P2PTransfer;
  compact?: boolean;
  lang: Language;
  onCancel: (transferId: string) => void;
}

export const P2PTransferCard: React.FC<P2PTransferCardProps> = ({
  transfer,
  compact = false,
  lang,
  onCancel,
}) => {
  const t = TRANSLATIONS[lang];
  return (
    <div
      className={`bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-lg ${
        compact ? 'p-2.5 space-y-1.5' : 'p-3 space-y-2 max-w-sm w-full'
      }`}
    >
      {/* Top header with explicit P2P zero-server label */}
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100 dark:border-slate-800">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0284C7] dark:text-sky-400">
          <Zap className="w-3 h-3 shrink-0" />
          <span>{t.p2pZeroServerBadge}</span>
        </span>
        <span className="font-mono text-[10px] text-[#64748B] dark:text-slate-400 shrink-0">
          [{transfer.timestamp}]
        </span>
      </div>

      {/* File details row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <div className="w-7 h-7 rounded bg-[#F8FAFC] dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 flex items-center justify-center text-[#64748B] dark:text-slate-400 shrink-0 mt-0.5">
            <FileText className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate"
              title={transfer.fileName}
            >
              {transfer.fileName}
            </p>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#64748B] dark:text-slate-400">
              <span>{transfer.fileSize}</span>
              <span aria-hidden="true">·</span>
              <span>
                {transfer.status === 'transferring'
                  ? `${transfer.speedMbps} MB/s (${transfer.progress}%)`
                  : transfer.status === 'completed'
                  ? t.completed100
                  : t.cancelledStatus}
              </span>
            </div>
          </div>
        </div>

        {transfer.status === 'transferring' ? (
          <button
            type="button"
            onClick={() => onCancel(transfer.id)}
            title={t.cancel}
            className="p-1 text-[#64748B] dark:text-slate-400 hover:text-rose-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : transfer.status === 'completed' ? (
          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-1" />
        ) : (
          <XCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-1" />
        )}
      </div>

      {/* Progress Bar */}
      <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          style={{ width: `${transfer.progress}%` }}
          className={`h-full transition-all duration-300 ${
            transfer.status === 'cancelled'
              ? 'bg-[#EF4444]'
              : transfer.status === 'completed'
              ? 'bg-[#10B981]'
              : 'bg-[#0284C7]'
          }`}
        />
      </div>

      {/* Footer peer metadata */}
      <div className="flex items-center justify-between text-[10px] text-[#64748B] dark:text-slate-400">
        <span className="truncate">
          {transfer.direction === 'outgoing'
            ? t.toPeer.replace('{peer}', transfer.peerName)
            : t.fromPeer.replace('{peer}', transfer.peerName)}
        </span>
        {transfer.status === 'completed' ? (
          <span className="inline-flex items-center gap-1 font-medium text-[#10B981]">
            <Download className="w-3 h-3" />
            <span>{t.savedLocally}</span>
          </span>
        ) : (
          <span className="font-mono truncate">{t.p2pZeroServerBadge}</span>
        )}
      </div>
    </div>
  );
};
