import { useState } from 'react';
import { AlertCircle, Check, Copy } from 'lucide-react';
import { getGoogleOAuthDiagnosticInfo } from '../../services/firebase';

interface GoogleOAuthOriginNoticeProps {
  onNotify?: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function GoogleOAuthOriginNotice({
  onNotify,
}: GoogleOAuthOriginNoticeProps) {
  const info = getGoogleOAuthDiagnosticInfo();
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  if (!info.isExternalDeploymentHost && !info.isEmbeddedWebView) {
    return null;
  }

  const handleCopyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(info.origin);
      setCopiedOrigin(true);
      onNotify?.(
        'success',
        `Origin ${info.origin} berhasil disalin untuk Google Cloud Console.`
      );
      window.setTimeout(() => setCopiedOrigin(false), 2500);
    } catch {
      onNotify?.('info', `Salin manual URL origin: ${info.origin}`);
    }
  };

  if (info.isEmbeddedWebView) {
    return (
      <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" />
        <div className="leading-relaxed">
          Anda membuka aplikasi di browser bawaan aplikasi lain (WhatsApp/media sosial). Google memblokir login OAuth di WebView—buka link ini langsung di{' '}
          <strong>Chrome</strong> atau <strong>Safari</strong>.
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-blue-200/80 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/35 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div className="space-y-0.5 min-w-0">
        <div className="font-semibold text-blue-900 dark:text-blue-200">
          Otorisasi Domain Eksternal Google OAuth ({info.hostname})
        </div>
        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          Jika muncul error kebijakan OAuth 2.0 saat klik Hubung Google, daftarkan{' '}
          <code className="font-mono font-semibold text-slate-900 dark:text-white">
            {info.origin}
          </code>{' '}
          ke <strong>Authorized JavaScript origins</strong> pada Google Cloud Console (Client ID{' '}
          <code className="font-mono text-[10px] break-all">{info.clientId}</code>) atau pasang{' '}
          <code className="font-mono font-semibold">VITE_GOOGLE_OAUTH_CLIENT_ID</code> milik Anda.
        </p>
      </div>
      <button
        type="button"
        onClick={() => void handleCopyOrigin()}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-blue-800 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 whitespace-nowrap shrink-0 self-start sm:self-center"
      >
        {copiedOrigin ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-600" />
            Origin Disalin
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" />
            Salin Origin
          </>
        )}
      </button>
    </div>
  );
}
