import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Cake,
  Calendar,
  CheckCircle2,
  Compass,
  Gift,
  HeartHandshake,
  Image as ImageIcon,
  MapPin,
  Megaphone,
  MessageSquare,
  Package,
  Pin,
  Plus,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  FREE_MONTHLY_REQUEST_LIMIT,
  HelpCategory,
  ItemKind,
  PostType,
  PurchaseItemLine,
  formatRelativeTime,
  formatUsdCents,
} from '../types/jisr';
import { authFetch } from '../lib/firebase';
import { getFrameClass, getTitleLabel } from '../lib/rewards';
import { compressImageToDataUrl, useJisr } from '../context/JisrContext';
import {
  getCategoryLabel,
  getItemKindLabel,
  getItemStatusLabel,
  getPostTypeLabel,
  getRoleLabel,
  pick,
} from '../i18n/translations';

export const NeighborhoodHub: React.FC = () => {
  const {
    lang,
    user,
    activeNeighborhood,
    activeMembership,
    items,
    posts,
    members,
    monthlyRequestsUsed,
    refreshNeighborhoodData,
    refreshMe,
    openItemChat,
    openGiftModal,
    setScreen,
    notify,
  } = useJisr();

  const canSupervise = Boolean(
    user?.isPlatformAdmin ||
      user?.role === 'supervisor' ||
      activeMembership?.roleInNeighborhood === 'supervisor' ||
      (activeNeighborhood && user && activeNeighborhood.supervisorUserId === user.id),
  );

  const [tab, setTab] = useState<'items' | 'posts' | 'members'>('items');
  const [kindFilter, setKindFilter] = useState<'all' | ItemKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'accepted' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerStep, setComposerStep] = useState<1 | 2>(1);

  // Item composer state
  const [itemKind, setItemKind] = useState<ItemKind>('help');
  const [category, setCategory] = useState<HelpCategory>('grocery');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [preferredTime, setPreferredTime] = useState('Today, afternoon');
  const [locationNote, setLocationNote] = useState('');
  const [preferredStore, setPreferredStore] = useState('');
  const [budgetUsd, setBudgetUsd] = useState('');
  const [costShareUsd, setCostShareUsd] = useState('');
  const [allergensOrSize, setAllergensOrSize] = useState('');
  const [purchaseLines, setPurchaseLines] = useState<PurchaseItemLine[]>([
    { id: '1', name: '', quantity: 1 },
  ]);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Post composer state
  const [postComposerOpen, setPostComposerOpen] = useState(false);
  const [postType, setPostType] = useState<PostType>('post');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [pinNotice, setPinNotice] = useState(false);

  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      if (kindFilter !== 'all' && it.itemKind !== kindFilter) return false;
      if (statusFilter !== 'all' && it.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !it.title.toLowerCase().includes(q) &&
          !it.description.toLowerCase().includes(q) &&
          !it.locationNote.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [items, kindFilter, statusFilter, search]);

  const selectKindPreset = (k: ItemKind) => {
    setItemKind(k);
    if (k === 'purchase') setCategory('grocery');
    if (k === 'food_drop') setCategory('meal');
    if (k === 'cake_drop') setCategory('cake');
    if (k === 'parcel_drop') setCategory('parcel');
    if (k === 'help') setCategory('grocery');
  };

  useEffect(() => {
    try {
      const preset = window.sessionStorage.getItem('jisr_open_composer_kind') as ItemKind | null;
      if (preset && ['help', 'purchase', 'food_drop', 'cake_drop', 'parcel_drop'].includes(preset)) {
        window.sessionStorage.removeItem('jisr_open_composer_kind');
        selectKindPreset(preset);
        setTab('items');
        setComposerStep(2);
        setComposerOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 960);
      setImageDataUrl(dataUrl);
    } catch {
      notify(pick(lang, 'تعذّر قراءة الصورة', 'Invalid image file'), undefined, 'danger');
    }
  };

  const attachGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        notify(pick(lang, 'تم إرفاق الإحداثيات', 'GPS coordinates attached'), undefined, 'green');
      },
      () => notify(pick(lang, 'لم يتم السماح بالموقع', 'Location access declined'), undefined, 'navy'),
    );
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNeighborhood) return;
    const validLines = purchaseLines.filter((l) => l.name.trim().length > 0);
    setSubmitting(true);
    try {
      const res = await authFetch('/api/items', {
        method: 'POST',
        body: JSON.stringify({
          neighborhoodId: activeNeighborhood.id,
          itemKind,
          category,
          title: title.trim(),
          description:
            description.trim() ||
            validLines.map((l) => `${l.name} (x${l.quantity})`).join(', '),
          structuredItems: itemKind === 'purchase' ? validLines : undefined,
          preferredStore: itemKind === 'purchase' ? preferredStore.trim() || null : null,
          estimatedBudgetUsd:
            itemKind === 'purchase' && budgetUsd.trim() ? Number(budgetUsd) : null,
          costShareUsd:
            ['food_drop', 'cake_drop', 'parcel_drop'].includes(itemKind) && costShareUsd.trim()
              ? Number(costShareUsd)
              : null,
          allergensOrSize:
            ['food_drop', 'cake_drop', 'parcel_drop'].includes(itemKind)
              ? allergensOrSize.trim() || null
              : null,
          preferredTime: preferredTime.trim() || 'Flexible',
          locationNote: locationNote.trim() || activeNeighborhood.district,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          imageDataUrl: user?.isPro ? imageDataUrl : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(
          pick(lang, 'تعذّر إرسال الطلب', 'Unable to submit item'),
          data.error,
          'danger',
        );
        if (data.code === 'QUOTA_REACHED') setScreen('plans');
        return;
      }
      setTitle('');
      setDescription('');
      setPreferredStore('');
      setBudgetUsd('');
      setCostShareUsd('');
      setAllergensOrSize('');
      setPurchaseLines([{ id: '1', name: '', quantity: 1 }]);
      setImageDataUrl(null);
      setCoords(null);
      setComposerStep(1);
      setComposerOpen(false);
      await refreshNeighborhoodData();
      await refreshMe(true);
      notify(pick(lang, 'تم النشر في الحي بنجاح', 'Published to neighborhood'), undefined, 'green');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccept = async (itemId: number) => {
    const res = await authFetch(`/api/items/${itemId}/accept`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      notify(pick(lang, 'تعذّر القبول', 'Could not accept'), data.error, 'danger');
      return;
    }
    await refreshNeighborhoodData();
    openItemChat(itemId);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNeighborhood) return;
    setSubmitting(true);
    try {
      const res = await authFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          neighborhoodId: activeNeighborhood.id,
          postType,
          title: postTitle.trim(),
          body: postBody.trim(),
          eventDate: postType === 'invite' ? eventDate.trim() || null : null,
          eventLocation: postType === 'invite' ? eventLocation.trim() || null : null,
          isPinned: canSupervise ? pinNotice : false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(pick(lang, 'تعذّر النشر', 'Could not publish post'), data.error, 'danger');
        return;
      }
      setPostTitle('');
      setPostBody('');
      setEventDate('');
      setEventLocation('');
      setPinNotice(false);
      setPostComposerOpen(false);
      await refreshNeighborhoodData();
      notify(pick(lang, 'تم نشر المشاركة في الحي', 'Post published'), undefined, 'green');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePost = async (postId: number) => {
    const res = await authFetch(`/api/posts/${postId}`, { method: 'DELETE' });
    if (res.ok) {
      await refreshNeighborhoodData();
      notify(pick(lang, 'تم حذف المنشور', 'Post deleted'), undefined, 'navy');
    }
  };

  const kindMetaIcon = (kind: ItemKind) => {
    if (kind === 'purchase') return <ShoppingBag className="w-4 h-4 text-[#1D4ED8]" />;
    if (kind === 'cake_drop' || kind === 'food_drop') return <Cake className="w-4 h-4 text-[#B45309]" />;
    if (kind === 'parcel_drop') return <Package className="w-4 h-4 text-[#0F213B]" />;
    return <HeartHandshake className="w-4 h-4 text-[#15803D]" />;
  };

  return (
    <div className="space-y-6 jisr-enter">
      {/* Header & Segmented Tabs */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#1D4ED8]">
            {activeNeighborhood?.name} · {activeNeighborhood?.city}
          </div>
          <h1 className="text-2xl font-bold text-[#0F213B]">
            {pick(lang, 'مركز الحي التفاعلي', 'Neighborhood Hub')}
          </h1>
          <p className="text-sm text-[#55657D]">
            {pick(
              lang,
              'طلبات مساعدة، شراء، طعام، كيك، طرود، منشورات، دعوات، وإشعارات رسمية.',
              'Help requests, purchase orders, food, cakes, parcel drop-offs, community posts, and official notices.',
            )}
          </p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0] gap-1 self-start lg:self-auto">
          {[
            { id: 'items' as const, label: pick(lang, 'الطلبات والمشاركات', 'Requests & Drops') },
            { id: 'posts' as const, label: pick(lang, 'المنشورات والإشعارات', 'Posts & Notices') },
            { id: 'members' as const, label: pick(lang, 'الجيران والهدايا', 'Neighbors') },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[38px] px-3.5 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                tab === t.id ? 'bg-white text-[#0F213B] shadow-sm' : 'text-[#55657D] hover:text-[#0F213B]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'items' && (
        <div className="space-y-5">
          {/* Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className={`w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 ${lang === 'ar' ? 'right-3' : 'left-3'}`} />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={pick(lang, 'بحث في الطلبات...', 'Search items...')}
                  className={`w-full min-h-[40px] rounded-lg border border-[#E2E8F0] bg-white text-sm ${lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'}`}
                />
              </div>

              <select
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as 'all' | ItemKind)}
                className="min-h-[40px] px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm"
              >
                <option value="all">{pick(lang, 'كل الأنواع', 'All Types')}</option>
                {(['help', 'purchase', 'food_drop', 'cake_drop', 'parcel_drop'] as ItemKind[]).map((k) => (
                  <option key={k} value={k}>
                    {getItemKindLabel(k, lang)}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="min-h-[40px] px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm"
              >
                <option value="all">{pick(lang, 'كل الحالات', 'All Statuses')}</option>
                <option value="open">{pick(lang, 'متاح', 'Open')}</option>
                <option value="accepted">{pick(lang, 'قيد التنفيذ', 'In Progress')}</option>
                <option value="completed">{pick(lang, 'مكتمل', 'Completed')}</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setComposerStep(1);
                setComposerOpen((v) => !v);
              }}
              className="min-h-[44px] px-5 rounded-lg bg-[#0F213B] hover:bg-[#183257] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer jisr-interactive self-start lg:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>{composerOpen ? pick(lang, 'إغلاق النموذج', 'Close Form') : pick(lang, 'إرسال طلب أو مشاركة', 'New Request or Drop')}</span>
            </button>
          </div>

          {/* 2-Step Guided Composer */}
          {composerOpen && (
            <form onSubmit={handleCreateItem} className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5 jisr-enter jisr-senior-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[#1D4ED8]">
                    {composerStep === 1
                      ? pick(lang, 'الخطوة 1 من 2 · اختر النوع', 'Step 1 of 2 · Choose Type')
                      : pick(lang, 'الخطوة 2 من 2 · أضف التفاصيل', 'Step 2 of 2 · Add Details')}
                  </div>
                  <h2 className="text-lg font-bold text-[#0F213B]">
                    {composerStep === 1
                      ? pick(lang, 'ماذا تريد أن ترسل للحي؟', 'What would you like to send?')
                      : getItemKindLabel(itemKind, lang)}
                  </h2>
                </div>
                {!user?.isPro && (
                  <span className="text-xs font-semibold text-[#55657D] tabular-nums">
                    {pick(
                      lang,
                      `المجاني هذا الشهر: ${monthlyRequestsUsed} / ${FREE_MONTHLY_REQUEST_LIMIT}`,
                      `Monthly free usage: ${monthlyRequestsUsed} / ${FREE_MONTHLY_REQUEST_LIMIT}`,
                    )}
                  </span>
                )}
              </div>

              {composerStep === 1 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(
                    [
                      {
                        kind: 'help' as ItemKind,
                        icon: HeartHandshake,
                        color: 'text-[#15803D] bg-[#ECFDF5]',
                        descAr: 'تسوق بسيط، صيدلية، صيانة أو مرافقة',
                        descEn: 'Errands, pharmacy, repair or escort',
                      },
                      {
                        kind: 'purchase' as ItemKind,
                        icon: ShoppingBag,
                        color: 'text-[#1D4ED8] bg-[#EFF6FF]',
                        descAr: 'قائمة أصناف وميزانية تقديرية (USD)',
                        descEn: 'Item list with USD budget estimate',
                      },
                      {
                        kind: 'food_drop' as ItemKind,
                        icon: Utensils,
                        color: 'text-[#B45309] bg-[#FFFBEB]',
                        descAr: 'مشاركة وجبات منزلية مع الجيران',
                        descEn: 'Share home-cooked meals locally',
                      },
                      {
                        kind: 'cake_drop' as ItemKind,
                        icon: Cake,
                        color: 'text-[#BE185D] bg-[#FDF2F8]',
                        descAr: 'كيك ومخبوزات منزلية طازجة',
                        descEn: 'Homemade cakes and baked treats',
                      },
                      {
                        kind: 'parcel_drop' as ItemKind,
                        icon: Package,
                        color: 'text-[#0F213B] bg-[#F1F5F9]',
                        descAr: 'توصيل أو استلام طرد داخل الحي',
                        descEn: 'Local parcel pickup or drop-off',
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.kind}
                        type="button"
                        onClick={() => {
                          selectKindPreset(opt.kind);
                          setComposerStep(2);
                        }}
                        className="p-4 rounded-xl border border-[#CBD5E1] hover:border-[#0F213B] hover:bg-[#F8FAFC] text-start flex items-start gap-3 cursor-pointer jisr-interactive"
                      >
                        <div className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${opt.color}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="space-y-0.5">
                          <div className="text-sm font-bold text-[#0F213B]">
                            {getItemKindLabel(opt.kind, lang)}
                          </div>
                          <div className="text-xs text-[#55657D]">
                            {lang === 'ar' ? opt.descAr : opt.descEn}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setComposerStep(1)}
                    className="min-h-[38px] px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#0F213B] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className={`w-3.5 h-3.5 ${lang === 'ar' ? 'rotate-180' : ''}`} />
                    <span>{pick(lang, 'تغيير النوع', 'Change Type')}</span>
                  </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#0F213B]">
                    {pick(lang, 'العنوان الواضح *', 'Title *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      itemKind === 'cake_drop'
                        ? pick(lang, 'مثال: كيك منزلي طازج للمشاركة', 'e.g. Fresh homemade lemon cake to share')
                        : itemKind === 'food_drop'
                        ? pick(lang, 'مثال: وجبات منزلية دافئة لعائلة أو مسن', 'e.g. Extra home-cooked meal trays available')
                        : itemKind === 'parcel_drop'
                        ? pick(lang, 'مثال: توصيل طرد صغير من المكتب', 'e.g. Small parcel drop-off near downtown')
                        : itemKind === 'purchase'
                        ? pick(lang, 'مثال: طلب شراء أغراض من الصيدلية / البقالة', 'e.g. Pharmacy & grocery run order')
                        : pick(lang, 'مثال: مساعدة بسيطة في إصلاح مصباح', 'e.g. Quick help replacing a hallway light')
                    }
                    className="w-full min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-[#0F213B]">
                    {pick(lang, 'الفئة', 'Category')}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as HelpCategory)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD5E1] text-sm"
                  >
                    {(['grocery', 'medicine', 'repair', 'escort', 'companion', 'delivery', 'meal', 'cake', 'parcel'] as HelpCategory[]).map(
                      (c) => (
                        <option key={c} value={c}>
                          {getCategoryLabel(c, lang)}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-[#0F213B]">
                    {pick(lang, 'الوقت المناسب *', 'Preferred Time *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#0F213B]">
                    {pick(lang, 'الموقع / الشارع داخل الحي *', 'Pickup / Drop-off Spot *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={locationNote}
                    onChange={(e) => setLocationNote(e.target.value)}
                    placeholder={pick(lang, 'مثال: شارع الزهور، قرب البوابة الشرقية', 'e.g. Oak St., near East Gate')}
                    className="w-full min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                </div>

                {itemKind === 'purchase' && (
                  <>
                    <div className="sm:col-span-2 space-y-2 border border-[#E2E8F0] rounded-lg p-4 bg-[#F8FAFC]">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#0F213B]">
                          {pick(lang, 'قائمة المشتريات', 'Purchase Item List')}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPurchaseLines((prev) => [
                              ...prev,
                              { id: String(Date.now()), name: '', quantity: 1 },
                            ])
                          }
                          className="text-xs font-semibold text-[#1D4ED8] cursor-pointer"
                        >
                          {pick(lang, '+ إضافة صنف', '+ Add item')}
                        </button>
                      </div>
                      {purchaseLines.map((line, idx) => (
                        <div key={line.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={line.name}
                            onChange={(e) =>
                              setPurchaseLines((prev) =>
                                prev.map((l) => (l.id === line.id ? { ...l, name: e.target.value } : l)),
                              )
                            }
                            placeholder={pick(lang, `اسم الصنف ${idx + 1}`, `Item ${idx + 1}`)}
                            className="flex-1 min-h-[38px] px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                          />
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={line.quantity}
                            onChange={(e) =>
                              setPurchaseLines((prev) =>
                                prev.map((l) =>
                                  l.id === line.id
                                    ? { ...l, quantity: Math.max(1, Number(e.target.value) || 1) }
                                    : l,
                                ),
                              )
                            }
                            className="w-16 min-h-[38px] px-2 rounded-lg border border-[#CBD5E1] bg-white text-sm tabular-nums text-center"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-sm font-semibold text-[#0F213B]">
                        {pick(lang, 'المتجر / الصيدلية المفضلة', 'Preferred Store / Pharmacy')}
                      </label>
                      <input
                        type="text"
                        value={preferredStore}
                        onChange={(e) => setPreferredStore(e.target.value)}
                        className="w-full min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-sm font-semibold text-[#0F213B]">
                        {pick(lang, 'الميزانية التقديرية (USD)', 'Estimated Budget (USD)')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={budgetUsd}
                        onChange={(e) => setBudgetUsd(e.target.value)}
                        placeholder="25.00"
                        className="w-full min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm tabular-nums"
                      />
                    </div>
                  </>
                )}

                {['food_drop', 'cake_drop', 'parcel_drop'].includes(itemKind) && (
                  <>
                    <div className="space-y-1.5">
                      <label className="block text-sm font-semibold text-[#0F213B]">
                        {itemKind === 'parcel_drop'
                          ? pick(lang, 'حجم الطرد والوزن التقريبي', 'Parcel Size & Approx. Weight')
                          : pick(lang, 'عدد الحصص ومسببات الحساسية', 'Servings & Allergen Notes')}
                      </label>
                      <input
                        type="text"
                        value={allergensOrSize}
                        onChange={(e) => setAllergensOrSize(e.target.value)}
                        placeholder={
                          itemKind === 'parcel_drop'
                            ? pick(lang, 'صندوق صغير · 1 كجم', 'Small box · ~1 kg')
                            : pick(lang, '6 حصص · يحتوي على مكسرات', 'Serves 6 · Contains nuts/dairy')
                        }
                        className="w-full min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-sm font-semibold text-[#0F213B]">
                        {pick(lang, 'مشاركة تكلفة اختيارية (USD · 0 مجاني)', 'Optional Cost-Share (USD · 0 = Free)')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={costShareUsd}
                        onChange={(e) => setCostShareUsd(e.target.value)}
                        placeholder="0"
                        className="w-full min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm tabular-nums"
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#0F213B]">
                    {pick(lang, 'التفاصيل والملاحظات *', 'Description & Details *')}
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full p-3.5 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={attachGps}
                    className="min-h-[38px] px-3 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#0F213B] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>
                      {coords
                        ? `${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)}`
                        : pick(lang, 'إرفاق موقع GPS', 'Attach GPS')}
                    </span>
                  </button>

                  {user?.isPro ? (
                    <label className="min-h-[38px] px-3 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#0F213B] inline-flex items-center gap-1.5 cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      <span>{imageDataUrl ? pick(lang, 'تم إرفاق صورة', 'Photo attached') : pick(lang, 'إرفاق صورة', 'Attach Photo')}</span>
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setScreen('plans')}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      {pick(lang, 'إرفاق الصور متاح لعضوية Plus', 'Photo uploads included with Plus')}
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-6 rounded-lg bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer jisr-interactive"
                >
                  {submitting ? pick(lang, 'جارٍ الإرسال...', 'Publishing...') : pick(lang, 'إرسال للحي الآن', 'Publish Now')}
                </button>
              </div>
                </>
              )}
            </form>
          )}

          {/* Feed Grid */}
          {filteredItems.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-3">
              <Package className="w-7 h-7 text-[#64748B] mx-auto" />
              <p className="text-sm font-semibold text-[#0F213B]">
                {pick(lang, 'لا توجد طلبات مطابقة حالياً.', 'No items match your current filter.')}
              </p>
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="min-h-[40px] px-4 rounded-lg bg-[#0F213B] text-white text-sm font-semibold cursor-pointer"
              >
                {pick(lang, 'أضف أول طلب', 'Post the First Item')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredItems.map((it) => {
                const isMine = it.requesterId === user?.id;
                const isParticipant = isMine || it.volunteerId === user?.id;
                return (
                  <article
                    key={it.id}
                    className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#55657D]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F213B]">
                          {kindMetaIcon(it.itemKind)}
                          {getItemKindLabel(it.itemKind, lang)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          {it.isPriority ? `${pick(lang, 'أولوية Plus', 'Plus Priority')} · ` : ''}
                          {getItemStatusLabel(it.status, lang)}
                          {it.verifiedInPersonAt && (
                            <span className="inline-flex items-center gap-0.5 text-[#15803D] font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {pick(lang, 'موثقة', 'Verified')}
                            </span>
                          )}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-[#0F213B]">{it.title}</h3>
                      <p className="text-sm text-[#55657D] leading-relaxed">{it.description}</p>

                      {it.structuredItems && it.structuredItems.length > 0 && (
                        <ul className="border-t border-[#E2E8F0] pt-2 space-y-1 text-xs text-[#334155]">
                          {it.structuredItems.map((line) => (
                            <li key={line.id} className="flex justify-between">
                              <span>{line.name}</span>
                              <span className="tabular-nums font-semibold">×{line.quantity}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {it.imageDataUrl && (
                        <img
                          src={it.imageDataUrl}
                          alt={it.title}
                          className="w-full h-44 object-cover rounded-lg border border-[#E2E8F0]"
                        />
                      )}

                      <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>{it.requesterName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {it.locationNote}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{it.preferredTime}</span>
                        {it.estimatedBudgetUsdCents != null && it.estimatedBudgetUsdCents > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#0F213B] tabular-nums">
                              {pick(lang, 'ميزانية:', 'Est.')} {formatUsdCents(it.estimatedBudgetUsdCents)}
                            </span>
                          </>
                        )}
                        {it.costShareUsdCents != null && it.costShareUsdCents > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#0F213B] tabular-nums">
                              {pick(lang, 'مساهمة:', 'Cost-share')} {formatUsdCents(it.costShareUsdCents)}
                            </span>
                          </>
                        )}
                      </div>
                      {it.allergensOrSize && (
                        <p className="text-xs text-[#B45309] font-medium">{it.allergensOrSize}</p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
                      <span className="text-xs text-[#64748B]">
                        {formatRelativeTime(it.createdAt, lang)}
                      </span>
                      {it.status === 'open' && !isMine && (
                        <button
                          type="button"
                          onClick={() => void handleAccept(it.id)}
                          className="min-h-[40px] px-4 rounded-lg bg-[#0F213B] hover:bg-[#183257] text-white text-xs sm:text-sm font-semibold cursor-pointer jisr-interactive"
                        >
                          {pick(lang, 'أستطيع المساعدة', 'Accept & Help')}
                        </button>
                      )}
                      {isParticipant && it.status !== 'open' && (
                        <button
                          type="button"
                          onClick={() => openItemChat(it.id)}
                          className="min-h-[40px] px-4 rounded-lg border border-[#0F213B] text-[#0F213B] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>{pick(lang, 'فتح الدردشة', 'Open Chat')}</span>
                        </button>
                      )}
                      {isMine && it.status === 'open' && (
                        <span className="text-xs font-semibold text-[#64748B]">
                          {pick(lang, 'طلبك منشور', 'Your open post')}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'posts' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setPostComposerOpen((v) => !v)}
              className="min-h-[42px] px-4 rounded-lg bg-[#0F213B] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Megaphone className="w-4 h-4" />
              <span>{postComposerOpen ? pick(lang, 'إغلاق', 'Close') : pick(lang, 'نشر منشور أو دعوة أو إشعار', 'Publish Post, Invite or Notice')}</span>
            </button>
          </div>

          {postComposerOpen && (
            <form onSubmit={handleCreatePost} className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap gap-2">
                {(['post', 'invite', 'story', ...(canSupervise ? ['notice'] : [])] as PostType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPostType(t)}
                    className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                      postType === t
                        ? 'bg-[#0F213B] border-[#0F213B] text-white'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                    }`}
                  >
                    {getPostTypeLabel(t, lang)}
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder={pick(lang, 'العنوان...', 'Headline...')}
                className="w-full min-h-[42px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
              />
              <textarea
                rows={3}
                required
                value={postBody}
                onChange={(e) => setPostBody(e.target.value)}
                placeholder={pick(lang, 'اكتب تفاصيل المنشور أو الدعوة...', 'Share your announcement, story, or invite details...')}
                className="w-full p-3.5 rounded-lg border border-[#CBD5E1] text-sm"
              />
              {postType === 'invite' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    placeholder={pick(lang, 'التاريخ والوقت (مثال: الجمعة 5 مساءً)', 'Date & time')}
                    className="min-h-[40px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                  <input
                    type="text"
                    value={eventLocation}
                    onChange={(e) => setEventLocation(e.target.value)}
                    placeholder={pick(lang, 'موقع اللقاء', 'Meeting location')}
                    className="min-h-[40px] px-3.5 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                {canSupervise ? (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pinNotice}
                      onChange={(e) => setPinNotice(e.target.checked)}
                      className="accent-[#0F213B]"
                    />
                    <span>{pick(lang, 'تثبيت في أعلى الصفحة', 'Pin to top of neighborhood feed')}</span>
                  </label>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[42px] px-5 rounded-lg bg-[#15803D] text-white text-sm font-semibold cursor-pointer"
                >
                  {pick(lang, 'نشر', 'Publish')}
                </button>
              </div>
            </form>
          )}

          {posts.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center text-sm text-[#55657D]">
              {pick(lang, 'لا توجد منشورات أو إشعارات في هذا الحي بعد.', 'No posts or supervisor notices published in this neighborhood yet.')}
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((p) => (
                <article key={p.id} className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs font-semibold text-[#1D4ED8] inline-flex items-center gap-1.5">
                      {p.isPinned && <Pin className="w-3.5 h-3.5" />}
                      <span>{getPostTypeLabel(p.postType, lang)}</span>
                      <span className="text-[#94A3B8]">·</span>
                      <span className="text-[#64748B] font-normal">
                        {p.authorName} · {formatRelativeTime(p.createdAt, lang)}
                      </span>
                    </div>
                    {(p.authorId === user?.id || canSupervise) && (
                      <button
                        type="button"
                        onClick={() => void handleDeletePost(p.id)}
                        className="text-[#B91C1C] hover:bg-[#FEF2F2] p-1.5 rounded-lg cursor-pointer"
                        aria-label="Delete post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-[#0F213B]">{p.title}</h3>
                  <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-line">{p.body}</p>
                  {(p.eventDate || p.eventLocation) && (
                    <div className="text-xs text-[#55657D] flex flex-wrap gap-4 pt-1">
                      {p.eventDate && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {p.eventDate}
                        </span>
                      )}
                      {p.eventLocation && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {p.eventLocation}
                        </span>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'members' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {members.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 bg-white border border-[#E2E8F0] rounded-xl p-10 text-center text-sm text-[#55657D]">
              {pick(lang, 'لا يوجد أعضاء معتمدون آخرون بعد.', 'No approved neighbors listed yet.')}
            </div>
          ) : (
            members.map((m) => {
              const memberFrame = getFrameClass(m.equippedFrame);
              const memberTitle = getTitleLabel(m.equippedTitle, lang);
              const initials = (m.fullName || 'N').trim().slice(0, 1).toUpperCase();
              return (
                <div
                  key={m.id}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-11 h-11 rounded-full bg-[#EFF6FF] text-[#0F213B] font-bold text-sm flex items-center justify-center shrink-0 ${memberFrame}`}
                    >
                      {initials}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="text-base font-bold text-[#0F213B] truncate">
                        {m.fullName || 'Neighbor'}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#55657D]">
                        <span>{getRoleLabel(m.role, lang)}</span>
                        {memberTitle && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[10px] font-bold">
                            {memberTitle}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#334155] flex flex-wrap items-center gap-2 tabular-nums pt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-[#B45309]" />
                          {m.ratingAvg.toFixed(1)}
                        </span>
                        <span>·</span>
                        <span>
                          {m.helpsCompleted} {pick(lang, 'مساعدة', 'helps')}
                        </span>
                        {(m.karmaPoints ?? 0) > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-[#B45309] font-semibold">
                              {m.karmaPoints} {pick(lang, 'نقطة', 'pts')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  {m.id !== user?.id && (
                    <button
                      type="button"
                      onClick={() => openGiftModal({ userId: m.id, userName: m.fullName || 'Neighbor' })}
                      className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] hover:border-[#0F213B] text-xs font-semibold text-[#0F213B] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Gift className="w-4 h-4 text-[#B45309]" />
                      <span>{pick(lang, 'إرسال هدية شكر', 'Send Thank-You Gift')}</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
