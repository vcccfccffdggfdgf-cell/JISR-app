import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  Copy,
  Maximize2,
  QrCode,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';

interface VerificationCodePanelProps {
  itemId: number;
  role: 'requester' | 'volunteer';
  verificationCode?: string | null;
  onVerified?: () => void;
}

export const VerificationCodePanel: React.FC<VerificationCodePanelProps> = ({
  itemId,
  role,
  verificationCode,
  onVerified,
}) => {
  const { lang, verifyItemCode, notify } = useJisr();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrZoomed, setQrZoomed] = useState(false);

  // Volunteer entry state
  const [pinInput, setPinInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (role !== 'requester' || !verificationCode) {
      setQrDataUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(`JISR:${itemId}:${verificationCode}`, {
      width: 240,
      margin: 2,
      color: { dark: '#0F213B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [itemId, role, verificationCode]);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const submitPin = async (rawCode: string) => {
    setError(null);
    const cleaned = rawCode.trim();
    if (!cleaned) return;
    setBusy(true);
    const res = await verifyItemCode(itemId, cleaned);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || pick(lang, 'الرمز غير صحيح.', 'Code did not match.'));
      return;
    }
    setPinInput('');
    stopCamera();
    onVerified?.();
  };

  const startCameraScan = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        pick(
          lang,
          'الكاميرا غير متاحة على هذا المتصفح. يمكنك إدخال الأرقام الأربعة أو رفع صورة الرمز.',
          'Camera is unavailable here. Enter the 4 digits manually or upload a QR image.',
        ),
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScannerOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
          const tick = () => {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (video && canvas && video.readyState >= 2) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const decoded = jsQR(imgData.data, imgData.width, imgData.height);
                if (decoded?.data) {
                  stopCamera();
                  void submitPin(decoded.data);
                  return;
                }
              }
            }
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      }, 150);
    } catch {
      setError(
        pick(
          lang,
          'تعذّر تشغيل الكاميرا. أدخل الأرقام الـ 4 الظاهرة لدى جارك يدوياً.',
          'Could not access camera. Enter the 4-digit code shown on your neighbor’s phone.',
        ),
      );
    }
  };

  const scanFromImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        if (decoded?.data) {
          void submitPin(decoded.data);
        } else {
          setError(
            pick(
              lang,
              'لم يتم التعرف على رمز QR في الصورة. أدخل الأرقام الأربعة مباشرة.',
              'No QR code detected in that image. Enter the 4-digit code instead.',
            ),
          );
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  if (role === 'requester') {
    if (!verificationCode) return null;
    return (
      <>
        <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-5 jisr-senior-card">
          <div className="space-y-2 flex-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D]">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {pick(lang, 'رمز تأكيد التسليم (خاص بك)', 'Private handoff code')}
              </span>
            </div>
            <p className="text-sm text-[#475569]">
              {pick(
                lang,
                'أرِ هذا الرمز أو الـ QR للمتطوع عند إتمام المساعدة أمامك.',
                'Show this PIN or QR when your neighbor finishes in person.',
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <div
                dir="ltr"
                className="px-5 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#CBD5E1] text-3xl sm:text-4xl font-bold tracking-[0.28em] text-[#0F172A] tabular-nums"
              >
                {verificationCode}
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(verificationCode).catch(() => {});
                  notify(pick(lang, 'تم نسخ الرمز', 'Code copied'), verificationCode, 'green');
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#0F172A] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>{pick(lang, 'نسخ', 'Copy')}</span>
              </button>
              {qrDataUrl && (
                <button
                  type="button"
                  onClick={() => setQrZoomed(true)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#0F172A] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                  <span>{pick(lang, 'تكبير', 'Zoom')}</span>
                </button>
              )}
            </div>
          </div>

          {qrDataUrl && (
            <button
              type="button"
              onClick={() => setQrZoomed(true)}
              className="w-28 h-28 p-2 bg-white border border-[#E5E7EB] rounded-2xl shrink-0 self-center cursor-pointer hover:shadow-sm transition-shadow"
              aria-label="Zoom QR code"
            >
              <img src={qrDataUrl} alt="Verification QR" className="w-full h-full object-contain" />
            </button>
          )}
        </section>

        {qrZoomed && qrDataUrl && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-[#0F213B]/60" onClick={() => setQrZoomed(false)} />
            <div className="relative bg-white rounded-2xl p-6 max-w-xs w-full text-center space-y-4 shadow-2xl jisr-pop">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#0F213B]">
                  {pick(lang, 'امسح للتأكيد الحضوري', 'Scan to Verify')}
                </span>
                <button
                  type="button"
                  onClick={() => setQrZoomed(false)}
                  className="p-1.5 rounded-lg border border-[#E2E8F0] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <img src={qrDataUrl} alt="Large Verification QR" className="w-56 h-56 mx-auto" />
              <div dir="ltr" className="text-3xl font-bold tracking-[0.3em] text-[#0F213B] tabular-nums">
                {verificationCode}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // Volunteer Verification Entry
  return (
    <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-3.5 jisr-senior-card">
      <div className="space-y-0.5">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
          <QrCode className="w-4 h-4 text-[#64748B]" />
          <span>{pick(lang, 'تأكيد التسليم أمام جارك', 'Confirm handoff in person')}</span>
        </div>
        <p className="text-xs sm:text-sm text-[#64748B]">
          {pick(
            lang,
            'أدخل الرمز المكون من 4 أرقام أو امسح رمز QR.',
            'Enter the 4-digit code or scan the QR shown by your neighbor.',
          )}
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
          {error}
        </div>
      )}

      {scannerOpen && (
        <div className="relative rounded-2xl overflow-hidden bg-black max-w-sm mx-auto">
          <video ref={videoRef} playsInline muted className="w-full h-56 object-cover" />
          <canvas ref={canvasRef} className="hidden" />
          <button
            type="button"
            onClick={stopCamera}
            className="absolute top-2 end-2 min-h-[34px] px-3 rounded-lg bg-white/95 text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>{pick(lang, 'إغلاق', 'Close')}</span>
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          dir="ltr"
          inputMode="numeric"
          maxLength={4}
          value={pinInput}
          onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="0000"
          className="w-32 min-h-[44px] px-3 rounded-xl bg-[#F7F8FA] border border-[#CBD5E1] text-center text-xl font-bold tracking-[0.25em] text-[#0F172A] tabular-nums"
        />
        <button
          type="button"
          disabled={busy || pinInput.length !== 4}
          onClick={() => void submitPin(pinInput)}
          className="min-h-[44px] px-5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{busy ? pick(lang, 'جارٍ التأكيد...', 'Verifying...') : pick(lang, 'تأكيد', 'Verify')}</span>
        </button>

        <button
          type="button"
          onClick={() => (scannerOpen ? stopCamera() : void startCameraScan())}
          className="min-h-[44px] px-4 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#0F172A] text-[#0F172A] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <Camera className="w-4 h-4" />
          <span>{pick(lang, 'مسح QR', 'Scan QR')}</span>
        </button>

        <label className="min-h-[44px] px-4 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#0F172A] text-[#0F172A] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
          <Upload className="w-4 h-4" />
          <span>{pick(lang, 'صورة', 'Image')}</span>
          <input type="file" accept="image/*" onChange={scanFromImage} className="hidden" />
        </label>
      </div>
    </section>
  );
};
