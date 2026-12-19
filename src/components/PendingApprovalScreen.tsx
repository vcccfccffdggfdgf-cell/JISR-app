import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Home, MapPin, RefreshCw, Send } from 'lucide-react';
import { SupervisorMessage } from '../types/jisr';
import { authFetch } from '../lib/firebase';
import { useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';
import { formatRelativeTime } from '../types/jisr';

export const PendingApprovalScreen: React.FC = () => {
  const { lang, activeNeighborhood, refreshMe, goHome, setScreen, notify } = useJisr();
  const [messages, setMessages] = useState<SupervisorMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const loadMessages = useCallback(async () => {
    if (!activeNeighborhood) return;
    try {
      const res = await authFetch(`/api/supervisor/messages?neighborhoodId=${activeNeighborhood.id}`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } catch {
      // ignore transient poll failure
    }
  }, [activeNeighborhood]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !activeNeighborhood) return;
    setSending(true);
    try {
      const res = await authFetch('/api/supervisor/messages', {
        method: 'POST',
        body: JSON.stringify({ neighborhoodId: activeNeighborhood.id, text: draft.trim() }),
      });
      if (res.ok) {
        setDraft('');
        await loadMessages();
      }
    } finally {
      setSending(false);
    }
  };

  const checkStatus = async () => {
    await refreshMe(false);
    await loadMessages();
    notify(pick(lang, 'تم تحديث حالة الطلب', 'Approval status refreshed'), undefined, 'navy');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 jisr-enter">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 space-y-4">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#B45309]">
          <Clock className="w-4 h-4" />
          <span>{pick(lang, 'بانتظار موافقة مشرف الحي', 'Awaiting Supervisor Approval')}</span>
        </div>

        <h1 className="text-2xl font-bold text-[#0F213B]">
          {activeNeighborhood?.name || pick(lang, 'طلب الانضمام قيد المراجعة', 'Membership Under Review')}
        </h1>

        {activeNeighborhood && (
          <p className="text-sm text-[#55657D] flex items-center gap-1.5">
            <MapPin className="w-4 h-4 shrink-0" />
            <span>
              {activeNeighborhood.district} · {activeNeighborhood.city} · {activeNeighborhood.country}
            </span>
          </p>
        )}

        <p className="text-sm text-[#334155] leading-relaxed">
          {pick(
            lang,
            'تم إرسال طلبك إلى مشرف الحي للتحقق من عضويتك وحماية خصوصية السكان. يمكنك مراسلة المشرف مباشرة بالأسفل حتى تتم الموافقة.',
            'Your request has been sent to the neighborhood supervisor for verification. You can message the supervisor directly below while waiting.',
          )}
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => void checkStatus()}
            className="min-h-[42px] px-4 rounded-lg bg-[#0F213B] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{pick(lang, 'تحديث الحالة', 'Check Approval Status')}</span>
          </button>
          <button
            type="button"
            onClick={goHome}
            className="min-h-[42px] px-4 rounded-lg border border-[#E2E8F0] text-[#0F213B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>{pick(lang, 'الرئيسية', 'Home Overview')}</span>
          </button>
          <button
            type="button"
            onClick={() => setScreen('onboarding')}
            className="min-h-[42px] px-4 rounded-lg border border-[#E2E8F0] text-[#55657D] text-sm font-semibold cursor-pointer"
          >
            {pick(lang, 'تغيير الحي', 'Change Neighborhood')}
          </button>
        </div>
      </div>

      {/* Direct Resident -> Supervisor Thread */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <h2 className="font-bold text-sm text-[#0F213B]">
            {pick(lang, 'المراسلة المباشرة مع مشرف الحي', 'Direct Message with Supervisor')}
          </h2>
          <span className="text-xs text-[#64748B] tabular-nums">{messages.length}</span>
        </div>

        <div className="p-5 space-y-3 min-h-[220px] max-h-[380px] overflow-y-auto bg-[#F8FAFC]">
          {messages.length === 0 ? (
            <p className="text-sm text-[#64748B] text-center py-8">
              {pick(
                lang,
                'أرسل رسالة قصيرة لتعريف مشرف الحي بنفسك.',
                'Write a brief note below to introduce yourself to your neighborhood supervisor.',
              )}
            </p>
          ) : (
            messages.map((m) => {
              const mine = m.senderRole === 'resident';
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-xl px-4 py-3 text-sm space-y-1 ${
                      mine
                        ? 'bg-[#0F213B] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#0F213B]'
                    }`}
                  >
                    <p>{m.text}</p>
                    <div className={`text-[11px] ${mine ? 'text-white/70' : 'text-[#64748B]'}`}>
                      {m.senderName || (mine ? pick(lang, 'أنت', 'You') : pick(lang, 'مشرف الحي', 'Supervisor'))} · {formatRelativeTime(m.createdAt, lang)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleSend} className="p-4 border-t border-[#E2E8F0] bg-white flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={pick(lang, 'اكتب رسالة للمشرف...', 'Write a message to the supervisor...')}
            className="flex-1 min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="min-h-[42px] px-4 rounded-lg bg-[#0F213B] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{pick(lang, 'إرسال', 'Send')}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
