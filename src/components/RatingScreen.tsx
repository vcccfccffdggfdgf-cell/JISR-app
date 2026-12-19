import React, { useState } from 'react';
import { Gift, Star } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';

export const RatingScreen: React.FC = () => {
  const { lang, user, items, ratingItemId, setScreen, refreshNeighborhoodData, openGiftModal, notify } =
    useJisr();
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const item = items.find((i) => i.id === ratingItemId) || null;
  const counterpartyId = item
    ? item.requesterId === user?.id
      ? item.volunteerId
      : item.requesterId
    : null;
  const counterpartyName = item
    ? item.requesterId === user?.id
      ? item.volunteerName || 'Volunteer'
      : item.requesterName || 'Resident'
    : 'Neighbor';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setSubmitting(true);
    try {
      const res = await authFetch(`/api/items/${item.id}/rate`, {
        method: 'POST',
        body: JSON.stringify({ stars, comment: comment.trim() }),
      });
      if (res.ok) {
        await refreshNeighborhoodData();
        notify(pick(lang, 'تم حفظ التقييم بنجاح', 'Rating saved'), undefined, 'green');
        setScreen('home');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto bg-white border border-[#E2E8F0] rounded-xl p-8 space-y-6 jisr-enter">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-bold text-[#0F213B]">
          {pick(lang, 'تقييم التجربة', 'Rate Your Experience')}
        </h1>
        <p className="text-sm text-[#55657D]">
          {pick(lang, `قيّم تعاونك مع ${counterpartyName}`, `Share honest feedback for ${counterpartyName}`)}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-center justify-center gap-2">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setStars(value)}
              className="p-2 cursor-pointer"
              aria-label={`${value} stars`}
            >
              <Star
                className={`w-8 h-8 ${value <= stars ? 'fill-[#B45309] text-[#B45309]' : 'text-[#CBD5E1]'}`}
              />
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={pick(lang, 'تعليق اختياري...', 'Optional note of thanks or feedback...')}
          className="w-full p-3.5 rounded-lg border border-[#CBD5E1] text-sm"
        />

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[46px] rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold cursor-pointer"
        >
          {submitting ? pick(lang, 'جارٍ الإرسال...', 'Submitting...') : pick(lang, 'إرسال التقييم', 'Submit Rating')}
        </button>
      </form>

      {counterpartyId && (
        <div className="border-t border-[#E2E8F0] pt-4 text-center">
          <button
            type="button"
            onClick={() => openGiftModal({ userId: counterpartyId, userName: counterpartyName, itemId: item?.id })}
            className="text-sm font-semibold text-[#1D4ED8] inline-flex items-center gap-1.5 hover:underline cursor-pointer"
          >
            <Gift className="w-4 h-4 text-[#B45309]" />
            <span>{pick(lang, 'إرسال هدية شكر حقيقية عبر Stripe', 'Send a real USD thank-you gift via Stripe')}</span>
          </button>
        </div>
      )}
    </div>
  );
};
