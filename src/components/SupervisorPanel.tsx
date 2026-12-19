import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  Membership,
  PaymentRecord,
  ReportRecord,
  SponsorRecord,
  SupervisorApplication,
  SupervisorMessage,
  formatRelativeTime,
  formatUsdCents,
} from '../types/jisr';
import { authFetch } from '../lib/firebase';
import { useJisr } from '../context/JisrContext';
import { getApprovalLabel, getRoleLabel, pick } from '../i18n/translations';

export const SupervisorPanel: React.FC = () => {
  const { lang, user, activeNeighborhood, notify } = useJisr();
  const [tab, setTab] = useState<
    'approvals' | 'inbox' | 'reports' | 'members' | 'applications' | 'sponsors' | 'payments'
  >('approvals');

  const [memberships, setMemberships] = useState<(Membership & { isBlocked?: boolean; helpsCompleted?: number })[]>([]);
  const [messages, setMessages] = useState<SupervisorMessage[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [applications, setApplications] = useState<SupervisorApplication[]>([]);
  const [sponsors, setSponsors] = useState<SponsorRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [selectedResidentId, setSelectedResidentId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [loading, setLoading] = useState(false);

  // Sponsor form
  const [sType, setSType] = useState<'ad' | 'charity'>('ad');
  const [sName, setSName] = useState('');
  const [sCategory, setSCategory] = useState('');
  const [sHeadline, setSHeadline] = useState('');
  const [sDescription, setSDescription] = useState('');
  const [sUrl, setSUrl] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!activeNeighborhood) return;
    setLoading(true);
    try {
      const res = await authFetch(`/api/supervisor/dashboard?neighborhoodId=${activeNeighborhood.id}`);
      if (res.ok) {
        const d = await res.json();
        setMemberships(d.memberships || []);
        setMessages(d.messages || []);
        setReports(d.reports || []);
        setApplications(d.applications || []);
        setSponsors(d.sponsors || []);
        setPayments(d.payments || []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeNeighborhood]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const decideMembership = async (id: number, decision: 'approved' | 'rejected') => {
    const res = await authFetch(`/api/supervisor/memberships/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      notify(
        decision === 'approved'
          ? pick(lang, 'تم قبول العضو', 'Member approved')
          : pick(lang, 'تم رفض الطلب', 'Request declined'),
        undefined,
        decision === 'approved' ? 'green' : 'danger',
      );
      await loadDashboard();
    }
  };

  const toggleBlock = async (userId: number, currentlyBlocked: boolean) => {
    if (!activeNeighborhood) return;
    const res = await authFetch(`/api/supervisor/users/${userId}/block`, {
      method: 'POST',
      body: JSON.stringify({ neighborhoodId: activeNeighborhood.id, blocked: !currentlyBlocked }),
    });
    if (res.ok) {
      await loadDashboard();
      notify(
        !currentlyBlocked
          ? pick(lang, 'تم تقييد الحساب', 'Member suspended')
          : pick(lang, 'تم رفع الحظر', 'Member restored'),
        undefined,
        'navy',
      );
    }
  };

  const resolveReport = async (id: number) => {
    const res = await authFetch(`/api/supervisor/reports/${id}/resolve`, { method: 'POST' });
    if (res.ok) {
      await loadDashboard();
      notify(pick(lang, 'تم إغلاق البلاغ', 'Report resolved'), undefined, 'green');
    }
  };

  const decideApplication = async (id: number, decision: 'approved' | 'rejected') => {
    const res = await authFetch(`/api/supervisor/applications/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      await loadDashboard();
      notify(pick(lang, 'تم تحديث طلب الإشراف', 'Supervisor application updated'), undefined, 'green');
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNeighborhood || !selectedResidentId || !replyText.trim()) return;
    const res = await authFetch('/api/supervisor/messages', {
      method: 'POST',
      body: JSON.stringify({
        neighborhoodId: activeNeighborhood.id,
        residentUserId: selectedResidentId,
        text: replyText.trim(),
      }),
    });
    if (res.ok) {
      setReplyText('');
      await loadDashboard();
    }
  };

  const addSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNeighborhood) return;
    const res = await authFetch('/api/supervisor/sponsors', {
      method: 'POST',
      body: JSON.stringify({
        neighborhoodId: activeNeighborhood.id,
        sponsorType: sType,
        name: sName.trim(),
        category: sCategory.trim(),
        headline: sHeadline.trim(),
        description: sDescription.trim(),
        contactUrl: sUrl.trim() || null,
      }),
    });
    if (res.ok) {
      setSName('');
      setSCategory('');
      setSHeadline('');
      setSDescription('');
      setSUrl('');
      await loadDashboard();
      notify(pick(lang, 'تمت إضافة الشريك / الإعلان', 'Sponsor published'), undefined, 'green');
    }
  };

  const deleteSponsor = async (id: number) => {
    const res = await authFetch(`/api/supervisor/sponsors/${id}`, { method: 'DELETE' });
    if (res.ok) await loadDashboard();
  };

  const pendingMembers = memberships.filter((m) => m.approvalStatus === 'pending');
  const threadResidentIds = Array.from(new Set(messages.map((m) => m.residentUserId)));
  const activeResidentThread = selectedResidentId
    ? messages.filter((m) => m.residentUserId === selectedResidentId)
    : [];

  return (
    <div className="space-y-6 jisr-enter">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#1D4ED8] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>{pick(lang, 'لوحة حوكمة الحي', 'Neighborhood Governance Console')}</span>
          </div>
          <h1 className="text-2xl font-bold text-[#0F213B]">
            {activeNeighborhood?.name || pick(lang, 'مشرف الحي', 'Supervisor Console')}
          </h1>
          <p className="text-sm text-[#64748B]">
            {pick(lang, 'إدارة الأعضاء والرسائل والبلاغات.', 'Manage members, messages, and reports.')}
          </p>
        </div>
        <div className="text-xs font-semibold text-[#55657D] tabular-nums">
          {loading ? pick(lang, 'جارٍ التحديث...', 'Syncing...') : `${pendingMembers.length} ${pick(lang, 'بانتظار الموافقة', 'pending')}`}
        </div>
      </div>

      {/* 3-Card Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            id: 'approvals' as const,
            label: pick(lang, 'بانتظار القبول', 'Pending Approvals'),
            value: pendingMembers.length,
            accent: 'text-[#1D4ED8]',
          },
          {
            id: 'inbox' as const,
            label: pick(lang, 'محادثات السكان', 'Resident Threads'),
            value: threadResidentIds.length,
            accent: 'text-[#0F213B]',
          },
          {
            id: 'reports' as const,
            label: pick(lang, 'البلاغات المفتوحة', 'Open Reports'),
            value: reports.filter((r) => r.status === 'open').length,
            accent: 'text-[#B91C1C]',
          },
        ].map((kpi) => (
          <button
            key={kpi.id}
            type="button"
            onClick={() => setTab(kpi.id)}
            className="bg-white border border-[#E2E8F0] hover:border-[#0F213B] rounded-xl p-5 text-start cursor-pointer jisr-interactive jisr-senior-card"
          >
            <div className={`text-3xl font-bold tabular-nums ${kpi.accent}`}>{kpi.value}</div>
            <div className="text-sm font-semibold text-[#55657D] mt-1">{kpi.label}</div>
          </button>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'approvals' as const, label: `${pick(lang, 'طلبات الانضمام', 'Join Approvals')} (${pendingMembers.length})` },
          { id: 'inbox' as const, label: pick(lang, 'رسائل السكان', 'Resident Inbox') },
          { id: 'reports' as const, label: `${pick(lang, 'البلاغات', 'Reports')} (${reports.filter((r) => r.status === 'open').length})` },
          { id: 'members' as const, label: pick(lang, 'الأعضاء', 'Members') },
          { id: 'applications' as const, label: pick(lang, 'طلبات الإشراف', 'Supervisor Apps') },
          ...(user?.isPlatformAdmin
            ? [{ id: 'payments' as const, label: pick(lang, 'سجل المدفوعات', 'Payments') }]
            : []),
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[38px] px-3.5 rounded-lg border text-xs sm:text-sm font-semibold cursor-pointer ${
              tab === t.id
                ? 'bg-[#0F213B] border-[#0F213B] text-white'
                : 'bg-white border-[#E2E8F0] text-[#334155]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'approvals' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
          {pendingMembers.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#55657D]">
              {pick(lang, 'لا توجد طلبات انضمام معلقة.', 'No pending join requests right now.')}
            </p>
          ) : (
            pendingMembers.map((m) => (
              <div key={m.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-bold text-[#0F213B]">{m.memberName || m.memberEmail}</div>
                  <div className="text-xs text-[#55657D]">
                    {m.memberPhone} · {getRoleLabel(m.roleInNeighborhood, lang)} · {formatRelativeTime(m.createdAt, lang)}
                  </div>
                  {m.joinNote && <p className="text-sm text-[#334155] pt-1">“{m.joinNote}”</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void decideMembership(m.id, 'approved')}
                    className="min-h-[42px] px-5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{pick(lang, 'قبول العضو', 'Approve')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void decideMembership(m.id, 'rejected')}
                    className="min-h-[42px] px-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>{pick(lang, 'رفض الطلب', 'Decline')}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] max-h-[420px] overflow-y-auto">
            {threadResidentIds.length === 0 ? (
              <p className="p-6 text-sm text-[#55657D]">
                {pick(lang, 'لا توجد رسائل واردة بعد.', 'No resident messages yet.')}
              </p>
            ) : (
              threadResidentIds.map((rid) => {
                const last = [...messages].reverse().find((m) => m.residentUserId === rid);
                return (
                  <button
                    key={rid}
                    type="button"
                    onClick={() => setSelectedResidentId(rid)}
                    className={`w-full p-4 text-start cursor-pointer ${
                      selectedResidentId === rid ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="font-bold text-sm text-[#0F213B]">{last?.residentName || 'Resident'}</div>
                    <div className="text-xs text-[#64748B] truncate">{last?.text}</div>
                  </button>
                );
              })
            )}
          </div>
          <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl flex flex-col overflow-hidden">
            <div className="p-5 space-y-3 min-h-[260px] max-h-[380px] overflow-y-auto bg-[#F8FAFC] flex-1">
              {!selectedResidentId ? (
                <p className="text-sm text-[#64748B] text-center py-10">
                  {pick(lang, 'اختر محادثة من القائمة.', 'Select a resident conversation.')}
                </p>
              ) : (
                activeResidentThread.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.senderRole === 'supervisor' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm ${
                        m.senderRole === 'supervisor'
                          ? 'bg-[#0F213B] text-white'
                          : 'bg-white border border-[#E2E8F0] text-[#0F213B]'
                      }`}
                    >
                      <p>{m.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            {selectedResidentId && (
              <form onSubmit={sendReply} className="p-4 border-t border-[#E2E8F0] flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={pick(lang, 'اكتب ردك الرسمي...', 'Write your official reply...')}
                  className="flex-1 min-h-[40px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-lg bg-[#0F213B] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{pick(lang, 'إرسال', 'Send')}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
          {reports.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#55657D]">
              {pick(lang, 'لا توجد بلاغات مسجلة.', 'No safety reports submitted.')}
            </p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-5 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-[#0F213B]">
                    {r.reporterName} → {r.reportedUserName}
                  </div>
                  <p className="text-sm text-[#334155]">{r.reason}</p>
                  <div className="text-xs text-[#64748B]">
                    {r.status} · {formatRelativeTime(r.createdAt, lang)}
                  </div>
                </div>
                {r.status === 'open' && (
                  <button
                    type="button"
                    onClick={() => void resolveReport(r.id)}
                    className="min-h-[36px] px-3.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                  >
                    {pick(lang, 'إغلاق البلاغ', 'Resolve')}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'members' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
          {memberships.map((m) => (
            <div key={m.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-sm text-[#0F213B]">{m.memberName || m.memberEmail}</div>
                <div className="text-xs text-[#55657D]">
                  {getRoleLabel(m.roleInNeighborhood, lang)} · {getApprovalLabel(m.approvalStatus, lang)} · {m.helpsCompleted ?? 0} {pick(lang, 'مساعدة', 'helps')}
                </div>
              </div>
              {m.userId !== user?.id && (
                <button
                  type="button"
                  onClick={() => void toggleBlock(m.userId, Boolean(m.isBlocked))}
                  className={`min-h-[36px] px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    m.isBlocked
                      ? 'border-[#15803D] text-[#15803D]'
                      : 'border-[#FECACA] text-[#B91C1C]'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{m.isBlocked ? pick(lang, 'رفع الحظر', 'Restore') : pick(lang, 'تقييد', 'Suspend')}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'applications' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
          {applications.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#55657D]">
              {pick(lang, 'لا توجد طلبات إشراف جديدة.', 'No supervisor applications.')}
            </p>
          ) : (
            applications.map((a) => (
              <div key={a.id} className="p-5 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-bold text-sm text-[#0F213B]">{a.applicantName || a.applicantEmail}</div>
                  <p className="text-sm text-[#334155]">{a.reason}</p>
                  <div className="text-xs text-[#64748B]">{a.status}</div>
                </div>
                {a.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void decideApplication(a.id, 'approved')}
                      className="min-h-[36px] px-3 rounded-lg bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                    >
                      {pick(lang, 'اعتماد', 'Approve')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void decideApplication(a.id, 'rejected')}
                      className="min-h-[36px] px-3 rounded-lg border border-[#FECACA] text-[#B91C1C] text-xs font-semibold cursor-pointer"
                    >
                      {pick(lang, 'رفض', 'Decline')}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'sponsors' && (
        <div className="space-y-5">
          <form onSubmit={addSponsor} className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F213B] inline-flex items-center gap-2">
              <Plus className="w-4 h-4" />
              <span>{pick(lang, 'إضافة إعلان محلي أو شريك خيري', 'Add Local Sponsor or Charity Partner')}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={sType}
                onChange={(e) => setSType(e.target.value as 'ad' | 'charity')}
                className="min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] text-sm"
              >
                <option value="ad">{pick(lang, 'إعلان محلي خفيف', 'Light Local Ad')}</option>
                <option value="charity">{pick(lang, 'شريك خيري / مجتمعي', 'Charity Partner')}</option>
              </select>
              <input
                type="text"
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder={pick(lang, 'اسم المتجر أو الجمعية', 'Organization / business name')}
                className="min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] text-sm"
              />
              <input
                type="text"
                required
                value={sCategory}
                onChange={(e) => setSCategory(e.target.value)}
                placeholder={pick(lang, 'التصنيف (صيدلية، بقالة...)', 'Category (Pharmacy, Bakery...)')}
                className="min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] text-sm"
              />
              <input
                type="url"
                value={sUrl}
                onChange={(e) => setSUrl(e.target.value)}
                placeholder="https://example.org"
                className="min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] text-sm"
              />
              <input
                type="text"
                required
                value={sHeadline}
                onChange={(e) => setSHeadline(e.target.value)}
                placeholder={pick(lang, 'عنوان موجز', 'Short headline')}
                className="sm:col-span-2 min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] text-sm"
              />
              <textarea
                rows={2}
                required
                value={sDescription}
                onChange={(e) => setSDescription(e.target.value)}
                placeholder={pick(lang, 'وصف العرض أو الشراكة...', 'Offer or partnership details...')}
                className="sm:col-span-2 p-3 rounded-lg border border-[#CBD5E1] text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-5 rounded-lg bg-[#0F213B] text-white text-sm font-semibold cursor-pointer"
            >
              {pick(lang, 'نشر الشريك', 'Publish Sponsor')}
            </button>
          </form>

          <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
            {sponsors.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#55657D]">
                {pick(lang, 'لا يوجد رعاة أو شركاء مضافون بعد.', 'No sponsors configured yet.')}
              </p>
            ) : (
              sponsors.map((s) => (
                <div key={s.id} className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-bold text-sm text-[#0F213B]">
                      {s.name} · <span className="font-normal text-[#55657D]">{s.sponsorType}</span>
                    </div>
                    <div className="text-xs text-[#55657D]">{s.headline}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteSponsor(s.id)}
                    className="p-2 text-[#B91C1C] cursor-pointer"
                    aria-label="Delete sponsor"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'payments' && user?.isPlatformAdmin && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
          {payments.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#55657D]">
              {pick(lang, 'لا توجد مدفوعات Stripe مسجلة بعد.', 'No Stripe transactions recorded yet.')}
            </p>
          ) : (
            payments.map((p) => (
              <div key={p.id} className="p-5 flex items-center justify-between gap-4 text-sm">
                <div>
                  <div className="font-bold text-[#0F213B]">{p.description || p.kind}</div>
                  <div className="text-xs text-[#55657D]">
                    {p.userName} · {p.status} · {formatRelativeTime(p.createdAt, lang)}
                  </div>
                </div>
                <div className="font-bold text-[#0F213B] tabular-nums">{formatUsdCents(p.amountUsdCents)}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
