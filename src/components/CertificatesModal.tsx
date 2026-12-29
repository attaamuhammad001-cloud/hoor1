import { useState } from 'react';
import { Award, ExternalLink } from 'lucide-react';
import type { PublicSettings } from '../types';
import { CrescentStarMark, Icon3DShield } from './Icons3D';
import { ModalSheet } from './UI';

export function CertificatesModal({
  open,
  onClose,
  settings,
}: {
  open: boolean;
  onClose: () => void;
  settings: PublicSettings;
}) {
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const certs = [
    { label: 'سرٹیفیکیٹ 1', sub: 'Official Registration Certificate', url: settings.certificate_1_url || '' },
    { label: 'سرٹیفیکیٹ 2', sub: 'Verified Platform Certificate', url: settings.certificate_2_url || '' },
  ].filter((c) => Boolean(c.url));

  return (
    <>
      <ModalSheet open={open} onClose={onClose} title="Official Certificates">
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#062458] via-[#0B409C] to-[#007A43] p-3.5 text-white">
            <Icon3DShield size={42} />
            <div>
              <p className="flex items-center gap-1 text-[11px] font-bold text-amber-200">
                <CrescentStarMark size={13} />
                <span>{settings.site_name}</span>
              </p>
              <p className="text-sm font-extrabold">تصدیق شدہ سرکاری سرٹیفیکیٹس</p>
            </div>
          </div>

          {certs.length === 0 ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
              <Award className="mx-auto mb-2 h-10 w-10 text-amber-600/70" />
              <p className="text-sm font-extrabold text-[#0A1F44]">کوئی سرٹیفیکیٹ ابھی اپلوڈ نہیں ہوا</p>
              <p className="mt-1 text-xs text-[#546E94]">
                ایڈمن پینل کی سیٹنگز سے 2 سرٹیفیکیٹس اپلوڈ ہوتے ہی یہاں شو ہو جائیں گے۔
              </p>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {certs.map((c, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setZoomUrl(c.url)}
                  className="group overflow-hidden rounded-2xl border-2 border-amber-300/70 bg-white text-left shadow-sm transition hover:border-emerald-500 hover:shadow-md"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F4F8FD]">
                    <img
                      src={c.url}
                      alt={c.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain p-1 transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[#0B409C]/10 px-3 py-2.5">
                    <div>
                      <p className="text-xs font-extrabold text-[#0A1F44]">{c.label}</p>
                      <p className="text-[10px] text-[#546E94]">{c.sub}</p>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-[#0B409C]" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </ModalSheet>

      <ModalSheet open={Boolean(zoomUrl)} onClose={() => setZoomUrl(null)} title="Certificate Preview">
        {zoomUrl && (
          <img
            src={zoomUrl}
            alt="Full Certificate"
            referrerPolicy="no-referrer"
            className="mx-auto max-h-[72vh] w-auto rounded-2xl border border-[#0B409C]/15 object-contain"
          />
        )}
      </ModalSheet>
    </>
  );
}
