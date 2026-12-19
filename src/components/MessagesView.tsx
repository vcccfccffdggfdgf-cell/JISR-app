import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { SupervisorMessage, formatRelativeTime } from '../types/jisr';
import { authFetch } from '../lib/firebase';
import { useJisr } from '../context/JisrContext';
import { getItemKindLabel, getItemStatusLabel, pick } from '../i18n/translations';

export const MessagesView: React.FC = () => {
  const { lang, user, activeNeighborhood, items, openItemChat } = useJisr();
  const [supMessages, setSupMessages] = useState<SupervisorMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const myThreads = items.filter(
    (it) =>
      it.status !== 'open' &&
      (it.requesterId === user?.id || it.volunteerId === user?.id),
  );

  const loadSupThread = useCallback(async () => {
    if (!activeNeighborhood) return;
    try {
      const res = await authFetch(`/api/supervisor/messages?neighborhoodId=${activeNeighborhood.id}`);
      if (res.ok) {
        const data = await res.json();
        setSupMessages(data.messages || []);
      }
    } catch {
      // ignore transient error
    }
  }, [activeNeighborhood]);

  useEffect(() => {
    void loadSupThread();
  }, [loadSupThread]);

  const sendToSupervisor = async (e: React.FormEvent) => {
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
        await loadSupThread();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 jisr-enter">
      {/* Request/Order Private Threads */}
      <section className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0]">
          <h1 className="text-lg font-bold text-[#0F213B] inline-flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#1D4ED8]" />
            <span>{pick(lang, 'محادثات الطلبات الخاصة', 'Private Request Chats')}</span>
          </h1>
        </div>
        {myThreads.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#55657D]">
            {pick(
              lang,
              'ستظهر هنا المحادثات الخاصة فور قبول طلب مساعدة أو شراء أو طرد.',
              'Private conversations appear automatically once a request, order, or drop-off is accepted.',
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {myThreads.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => openItemChat(it.id)}
                className="w-full px-6 py-4 text-start flex items-center justify-between gap-4 hover:bg-[#F8FAFC] cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-bold text-sm text-[#0F213B] truncate">{it.title}</div>
                  <div className="text-xs text-[#55657D]">
                    {getItemKindLabel(it.itemKind, lang)} · {getItemStatusLabel(it.status, lang)} · {formatRelativeTime(it.createdAt, lang)}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#1D4ED8] shrink-0">
                  {pick(lang, 'فتح ←', 'Open →')}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Direct Neighborhood Supervisor Line */}
      <section className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#1D4ED8]" />
          <h2 className="text-lg font-bold text-[#0F213B]">
            {pick(lang, 'التواصل المباشر مع مشرف الحي', 'Message Your Supervisor')}
          </h2>
        </div>

        <div className="p-5 space-y-3 min-h-[240px] max-h-[380px] overflow-y-auto bg-[#F8FAFC] flex-1">
          {supMessages.length === 0 ? (
            <p className="text-sm text-[#64748B] text-center py-10">
              {pick(
                lang,
                'تواصل مع مشرف حيك لأي استفسار أو مقترح أو بلاغ.',
                'Reach your neighborhood supervisor directly for questions, verifications, or concerns.',
              )}
            </p>
          ) : (
            supMessages.map((m) => {
              const mine = m.senderUserId === user?.id;
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm space-y-1 ${
                      mine
                        ? 'bg-[#0F213B] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#0F213B]'
                    }`}
                  >
                    <p>{m.text}</p>
                    <div className={`text-[11px] ${mine ? 'text-white/70' : 'text-[#64748B]'}`}>
                      {m.senderName} · {formatRelativeTime(m.createdAt, lang)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={sendToSupervisor} className="p-4 border-t border-[#E2E8F0] bg-white flex gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={pick(lang, 'اكتب رسالة لمشرف الحي...', 'Write to your supervisor...')}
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
      </section>
    </div>
  );
};
