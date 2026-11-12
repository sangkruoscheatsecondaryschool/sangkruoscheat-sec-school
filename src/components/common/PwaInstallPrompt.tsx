import { useState, useEffect } from 'react';
import { Download, X, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    // Check if running as standalone PWA
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone ||
      document.referrer.includes('android-app://');

    if (isStandalone) {
      return; // Already installed!
    }

    // Check if iOS
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIosDevice);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      // Wait 3 seconds after page load before showing prompt
      setTimeout(() => setShowPrompt(true), 3000);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      if (isIOS) {
        setShowIOSGuide(true);
      }
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setShowPrompt(false);
    }
    setDeferredPrompt(null);
  };

  if (!showPrompt && !showIOSGuide) return null;

  return (
    <>
      {/* Install Banner / Floating Pill */}
      {showPrompt && (
        <div className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-50 p-4 rounded-2xl bg-gradient-to-r from-blue-900 to-indigo-900 text-white shadow-2xl border border-blue-500/30 animate-in slide-in-from-bottom-5 duration-300">
          <div className="flex items-start justify-between gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-600/60 border border-blue-400/40 flex items-center justify-center shrink-0">
              <Smartphone className="h-5 w-5 text-amber-300" />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-xs font-bold font-moul text-amber-300">ដំឡើងកម្មវិធីលើទូរស័ព្ទ</h4>
              <p className="text-[11px] text-blue-100 mt-0.5 leading-snug">
                ដំឡើង Web App លើអេក្រង់ដើម (Home Screen) ដំណើរការលឿន ដូច App ទូរស័ព្ទពិតប្រាកដ!
              </p>
            </div>
            <button
              onClick={() => setShowPrompt(false)}
              className="text-blue-300 hover:text-white p-1 rounded-lg"
              title="បិទ"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex gap-2 mt-3 pt-2 border-t border-blue-800/60 justify-end">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowPrompt(false)}
              className="text-xs text-blue-200 hover:text-white hover:bg-white/10"
            >
              ពេលក្រោយ
            </Button>
            <Button
              size="sm"
              onClick={handleInstallClick}
              className="text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-900 shadow-md inline-flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              ដំឡើងឥឡូវនេះ (Install)
            </Button>
          </div>
        </div>
      )}

      {/* iOS Safari Guide Modal */}
      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 text-slate-800 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-sm text-blue-900 font-moul">របៀបដំឡើងលើ iPhone/iPad</h3>
              <button onClick={() => setShowIOSGuide(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="text-xs space-y-2 list-decimal list-inside text-slate-600">
              <li>បើកគេហទំព័រនេះនៅលើកម្មវិធី <strong>Safari</strong></li>
              <li>ចុចប៊ូតុង <strong>Share</strong> (រូបព្រួញចង្អុលឡើងលើ) នៅខាងក្រោមអេក្រង់</li>
              <li>រមូរចុះក្រោម ហើយជ្រើសរើសយក <strong>"Add to Home Screen"</strong> (បន្ថែមទៅអេក្រង់ដើម)</li>
              <li>ចុច <strong>"Add"</strong> ដើម្បីបញ្ចប់</li>
            </ol>
            <Button
              className="w-full mt-3 bg-blue-600 hover:bg-blue-700 text-white text-xs"
              onClick={() => setShowIOSGuide(false)}
            >
              បានយល់ហើយ
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
