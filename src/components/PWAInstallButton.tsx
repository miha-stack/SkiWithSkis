import React, { useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Hide only when already running as an installed standalone PWA
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-lg font-bold active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[40px] ${
          isInstallable
            ? 'bg-sky-700 text-white hover:bg-sky-800'
            : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
        } ${compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'} ${fullWidth ? 'w-full' : ''}`}
      >
        {isIOS ? (
          <Share className="w-4 h-4 shrink-0 text-sky-700" />
        ) : (
          <Download className={`w-4 h-4 shrink-0 ${isInstallable ? 'text-white' : 'text-sky-700'}`} />
        )}
        <span>{compact ? 'Install App' : 'Install App (PWA)'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install Ski With Skis on your device"
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6 border border-slate-200 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-950 text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-950">
                    Install Ski With Skis
                  </h3>
                  <p className="text-xs text-slate-500">
                    Namestitev na začetni zaslon (Offline PWA)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Iframe Warning (AI Studio Preview / Embedded View) */}
            {isInIframe && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
                <p className="font-bold">
                  Odprto v predogledu (iframe) — brskalniki tukaj blokirajo namestitev PWA.
                </p>
                <p className="leading-relaxed">
                  Kopirajte povezavo spodaj in jo odprite neposredno v <strong>Chrome</strong> (Android) ali <strong>Safari</strong> (iPhone/iPad), nato izberite namestitev.
                </p>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-slate-950 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-800"
                >
                  {copiedUrl ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedUrl ? 'Povezava kopirana!' : 'Kopiraj URL aplikacije'}</span>
                </button>
              </div>
            )}

            {/* Platform-Specific Step-by-Step Instructions */}
            {isIOS ? (
              <div className="space-y-2.5 text-sm text-slate-700">
                <p className="text-xs font-bold text-slate-900">
                  iPhone / iPad (Safari):
                </p>
                <ol className="space-y-2 text-xs leading-relaxed list-decimal list-inside">
                  <li>
                    Odprite aplikacijo neposredno v brskalniku <strong>Safari</strong> (ne znotraj druge aplikacije).
                  </li>
                  <li>
                    Tapnite ikono <strong>Deli / Share</strong> (kvadrat s puščico navzgor) v spodnji vrstici.
                  </li>
                  <li>
                    Pomaknite se navzdol in tapnite <strong>Dodaj na začetni zaslon (Add to Home Screen)</strong>.
                  </li>
                  <li>
                    Potrdite z <strong>Dodaj (Add)</strong> v zgornjem desnem kotu.
                  </li>
                </ol>
              </div>
            ) : isAndroid ? (
              <div className="space-y-2.5 text-sm text-slate-700">
                <p className="text-xs font-bold text-slate-900">
                  Android (Chrome / Samsung Internet / Edge):
                </p>
                <ol className="space-y-2 text-xs leading-relaxed list-decimal list-inside">
                  <li>
                    Odprite povezavo neposredno v <strong>Google Chrome</strong> (ne v predogledu znotraj druge aplikacije).
                  </li>
                  <li>
                    Tapnite meni <strong>⋮</strong> (tri pike) v zgornjem desnem kotu brskalnika.
                  </li>
                  <li>
                    Izberite <strong>Namesti aplikacijo (Install app)</strong> ali <strong>Dodaj na začetni zaslon (Add to Home screen)</strong>.
                  </li>
                  <li>
                    Potrdite namestitev — ikona <strong>SkiWithSkis</strong> se pojavi med aplikacijami in deluje tudi brez signala.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-2.5 text-sm text-slate-700">
                <p className="text-xs font-bold text-slate-900">
                  Namizni brskalnik (Chrome / Edge):
                </p>
                <ol className="space-y-2 text-xs leading-relaxed list-decimal list-inside">
                  <li>
                    Odprite aplikacijo v samostojnem zavihku brskalnika Chrome ali Edge.
                  </li>
                  <li>
                    Kliknite ikono za namestitev na desni strani naslovne vrstice (ali meni <strong>⋮ → Cast, save, and share → Install page as app</strong>).
                  </li>
                </ol>
              </div>
            )}

            {!isInIframe && (
              <button
                type="button"
                onClick={handleCopyUrl}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-100"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUrl ? 'URL kopiran v odložišče' : 'Kopiraj URL za odpiranje v Chrome / Safari'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 transition"
            >
              Zapri / Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
