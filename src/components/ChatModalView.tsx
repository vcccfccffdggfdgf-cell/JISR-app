import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  Gift,
  Image as ImageIcon,
  MapPin,
  Send,
  XCircle,
} from 'lucide-react';
import {
  ChatMessage,
  formatRelativeTime,
  mapsUrlForCoords,
} from '../types/jisr';
import { authFetch } from '../lib/firebase';
import { compressImageToDataUrl, useJisr } from '../context/JisrContext';
import { getItemStatusLabel, pick } from '../i18n/translations';
import { VerificationCodePanel } from './VerificationCodePanel';

export const ChatModalView: React.FC = () => {
  const {
    lang,
    user,
    items,
    activeItemId,
    setScreen,
    refreshNeighborhoodData,
    openRatingForItem,
    openGiftModal,
    notify,
  } = useJisr();

  const item = items.find((i) => i.id === activeItemId) || null;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');

  const loadMessages = useCallback(async () => {
    if (!activeItemId) return;
    const res = await authFetch(`/api/items/${activeItemId}/messages`);
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages || []);
    }
  }, [activeItemId]);

  useEffect(() => {
    void loadMessages();
    const poll = window.setInterval(() => {
      void loadMessages();
    }, 6000);
    return () => window.clearInterval(poll);
  }, [loadMessages]);

  if (!item) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-3">
        <p className="text-sm text-[#55657D]">
          {pick(lang, 'اختر محادثة من قائمة الرسائل.', 'Select a conversation from your Messages inbox.')}
        </p>
        <button
          type="button"
          onClick={() => setScreen('messages')}
          className="min-h-[40px] px-4 rounded-lg bg-[#0F213B] text-white text-sm font-semibold cursor-pointer"
        >
          {pick(lang, 'العودة للرسائل', 'Back to Messages')}
        </button>
      </div>
    );
  }

  const counterpartyId = item.requesterId === user?.id ? item.volunteerId : item.requesterId;
  const counterpartyName =
    item.requesterId === user?.id ? item.volunteerName || 'Volunteer' : item.requesterName || 'Resident';

  const sendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    try {
      const res = await authFetch(`/api/items/${item.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ kind: 'text', text: draft.trim() }),
      });
      if (res.ok) {
        setDraft('');
        await loadMessages();
      }
    } finally {
      setSending(false);
    }
  };

  const sendQuickReply = async (text: string) => {
    setSending(true);
    try {
      const res = await authFetch(`/api/items/${item.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ kind: 'text', text }),
      });
      if (res.ok) {
        await loadMessages();
      }
    } finally {
      setSending(false);
    }
  };

  const quickReplies = [
    pick(lang, 'أنا في الطريق', 'On my way'),
    pick(lang, 'وصلت عند الباب', 'At the door'),
    pick(lang, 'شكراً جزيلاً لك', 'Thank you very much'),
    pick(lang, 'تم التسليم بنجاح', 'Delivered safely'),
  ];

  const sendPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSending(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 960);
      const res = await authFetch(`/api/items/${item.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ kind: 'photo', imageDataUrl: dataUrl, text: '' }),
      });
      if (res.ok) await loadMessages();
    } catch {
      notify(pick(lang, 'تعذّر إرسال الصورة', 'Could not send photo'), undefined, 'danger');
    } finally {
      setSending(false);
    }
  };

  const shareLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const res = await authFetch(`/api/items/${item.id}/messages`, {
          method: 'POST',
          body: JSON.stringify({
            kind: 'location',
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            locationLabel: item.locationNote || 'Shared GPS pin',
          }),
        });
        if (res.ok) await loadMessages();
      },
      () => notify(pick(lang, 'تم رفض إذن الموقع', 'Location permission denied'), undefined, 'navy'),
    );
  };

  const markComplete = async () => {
    const res = await authFetch(`/api/items/${item.id}/complete`, { method: 'POST' });
    if (res.ok) {
      await refreshNeighborhoodData();
      openRatingForItem(item.id);
    }
  };

  const doCancel = async () => {
    const res = await authFetch(`/api/items/${item.id}/cancel`, { method: 'POST' });
    if (res.ok) {
      await refreshNeighborhoodData();
      setConfirmCancel(false);
      notify(pick(lang, 'تم إلغاء الطلب', 'Item cancelled'), undefined, 'navy');
      setScreen('messages');
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!counterpartyId || reportReason.trim().length < 5) return;
    const res = await authFetch('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        neighborhoodId: item.neighborhoodId,
        reportedUserId: counterpartyId,
        itemId: item.id,
        reason: reportReason.trim(),
      }),
    });
    if (res.ok) {
      setReportOpen(false);
      setReportReason('');
      notify(
        pick(lang, 'تم إرسال البلاغ لمشرف الحي', 'Report submitted to supervisor'),
        undefined,
        'green',
      );
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4 jisr-enter">
      {/* Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => setScreen('messages')}
            className="min-w-[38px] min-h-[38px] rounded-lg border border-[#E2E8F0] inline-flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className={`w-4 h-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
          </button>
          <div className="space-y-0.5">
            <h1 className="text-base sm:text-lg font-bold text-[#0F213B] flex flex-wrap items-center gap-2">
              <span>{item.title}</span>
              {item.verifiedInPersonAt && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[#15803D] text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {pick(lang, 'مؤكّدة حضورياً', 'Verified in Person')}
                </span>
              )}
            </h1>
            <p className="text-xs text-[#55657D]">
              {counterpartyName} · {getItemStatusLabel(item.status, lang)} · {item.locationNote}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {counterpartyId && (
            <button
              type="button"
              onClick={() =>
                openGiftModal({ userId: counterpartyId, userName: counterpartyName, itemId: item.id })
              }
              className="min-h-[38px] px-3 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#0F213B] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Gift className="w-4 h-4 text-[#B45309]" />
              <span>{pick(lang, 'هدية', 'Gift')}</span>
            </button>
          )}
          {item.status === 'accepted' && (
            <>
              <button
                type="button"
                onClick={() => void markComplete()}
                className="min-h-[38px] px-3.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{pick(lang, 'تم الإنجاز', 'Mark Complete')}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel((v) => !v)}
                className="min-h-[38px] px-3 rounded-lg border border-[#FECACA] text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                <span>{pick(lang, 'إلغاء', 'Cancel')}</span>
              </button>
            </>
          )}
          {counterpartyId && (
            <button
              type="button"
              onClick={() => setReportOpen((v) => !v)}
              className="min-h-[38px] px-2.5 rounded-lg border border-[#E2E8F0] text-[#55657D] cursor-pointer"
              aria-label="Report to supervisor"
            >
              <Flag className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {confirmCancel && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium text-[#B91C1C]">
            {pick(lang, 'هل أنت متأكد من إلغاء هذا الطلب؟', 'Confirm cancelling this active item?')}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmCancel(false)}
              className="min-h-[36px] px-3 rounded-lg bg-white border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
            >
              {pick(lang, 'تراجع', 'Keep')}
            </button>
            <button
              type="button"
              onClick={() => void doCancel()}
              className="min-h-[36px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
            >
              {pick(lang, 'تأكيد الإلغاء', 'Yes, Cancel')}
            </button>
          </div>
        </div>
      )}

      {reportOpen && (
        <form onSubmit={submitReport} className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-3">
          <p className="text-sm font-bold text-[#0F213B]">
            {pick(lang, 'إبلاغ مشرف الحي بسرية', 'Confidential Report to Neighborhood Supervisor')}
          </p>
          <textarea
            rows={2}
            required
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder={pick(lang, 'اشرح سبب البلاغ بوضوح...', 'Describe the safety concern...')}
            className="w-full p-3 rounded-lg border border-[#CBD5E1] text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReportOpen(false)} className="px-3 py-1.5 text-xs font-semibold text-[#55657D] cursor-pointer">
              {pick(lang, 'إلغاء', 'Cancel')}
            </button>
            <button type="submit" className="min-h-[36px] px-4 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer">
              {pick(lang, 'إرسال البلاغ', 'Submit Report')}
            </button>
          </div>
        </form>
      )}

      {/* In-Person PIN / QR Confirmation Panel */}
      {item.status === 'accepted' && (
        <VerificationCodePanel
          itemId={item.id}
          role={item.requesterId === user?.id ? 'requester' : 'volunteer'}
          verificationCode={item.verificationCode}
          onVerified={() => {
            void loadMessages();
            void refreshNeighborhoodData();
          }}
        />
      )}

      {/* Message Stream */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
        <div className="p-5 space-y-3 min-h-[320px] max-h-[520px] overflow-y-auto bg-[#F8FAFC]">
          {messages.map((m) => {
            if (m.kind === 'system') {
              return (
                <div key={m.id} className="text-center text-xs text-[#64748B] py-1">
                  {m.text}
                </div>
              );
            }
            if (m.kind === 'gift') {
              return (
                <div key={m.id} className="flex justify-center py-1">
                  <div className="max-w-[90%] rounded-xl px-4 py-3 bg-[#FFFBEB] border border-[#FCD34D] text-[#78350F] text-sm font-semibold text-center space-y-1 shadow-xs">
                    <div className="inline-flex items-center gap-1.5 text-xs text-[#B45309]">
                      <Gift className="w-4 h-4" />
                      <span>{pick(lang, 'هدية شكر داخل جسر', 'Jisr Appreciation Gift')}</span>
                    </div>
                    <p>{m.text}</p>
                    <div className="text-[11px] font-medium text-[#92400E]/80">
                      {m.senderName} · {formatRelativeTime(m.createdAt, lang)}
                    </div>
                  </div>
                </div>
              );
            }
            const mine = m.senderId === user?.id;
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] rounded-xl px-4 py-3 text-sm space-y-2 ${
                    mine
                      ? 'bg-[#0F213B] text-white'
                      : 'bg-white border border-[#E2E8F0] text-[#0F213B]'
                  }`}
                >
                  {m.kind === 'photo' && m.imageDataUrl && (
                    <img
                      src={m.imageDataUrl}
                      alt="Shared attachment"
                      className="rounded-lg max-h-64 w-auto object-cover"
                    />
                  )}
                  {m.kind === 'location' && m.latitude != null && m.longitude != null && (
                    <a
                      href={mapsUrlForCoords(m.latitude, m.longitude)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-2 font-semibold underline ${mine ? 'text-[#93C5FD]' : 'text-[#1D4ED8]'}`}
                    >
                      <MapPin className="w-4 h-4 shrink-0" />
                      <span>
                        {m.locationLabel || pick(lang, 'موقع مشارك على الخريطة', 'Open Shared Map Pin')} ({m.latitude.toFixed(4)}, {m.longitude.toFixed(4)})
                      </span>
                    </a>
                  )}
                  {m.text && <p>{m.text}</p>}
                  <div className={`text-[11px] ${mine ? 'text-white/70' : 'text-[#64748B]'}`}>
                    {m.senderName} · {formatRelativeTime(m.createdAt, lang)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* One-Tap Quick Replies */}
        <div className="px-4 pt-3 pb-1 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#64748B]">
            {pick(lang, 'ردود سريعة:', 'Quick reply:')}
          </span>
          {quickReplies.map((reply) => (
            <button
              key={reply}
              type="button"
              disabled={sending}
              onClick={() => void sendQuickReply(reply)}
              className="min-h-[34px] px-3 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0F213B] text-xs font-semibold text-[#0F213B] disabled:opacity-50 cursor-pointer transition-colors"
            >
              {reply}
            </button>
          ))}
        </div>

        <form onSubmit={sendText} className="p-4 bg-white space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#EFF6FF] inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#0F213B] cursor-pointer">
              <ImageIcon className="w-4 h-4 text-[#1D4ED8] shrink-0" />
              <span>{pick(lang, 'صورة', 'Photo')}</span>
              <input type="file" accept="image/*" onChange={sendPhoto} className="hidden" />
            </label>
            <button
              type="button"
              onClick={shareLocation}
              className="min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#EFF6FF] inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#0F213B] cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-[#15803D] shrink-0" />
              <span>{pick(lang, 'موقعي', 'Location')}</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={pick(lang, 'اكتب رسالتك هنا...', 'Write your message here...')}
              className="flex-1 min-h-[44px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="min-h-[44px] px-5 rounded-lg bg-[#0F213B] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{pick(lang, 'إرسال', 'Send')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
