import { ApprovalStatus, HelpCategory, ItemKind, ItemStatus, Language, PostType, UserRole } from '../types/jisr';

export function pick(lang: Language, ar: string, en: string): string {
  return lang === 'ar' ? ar : en;
}

export const ROLE_LABELS: Record<UserRole, { ar: string; en: string }> = {
  resident: { ar: 'مقيم / طالب مساعدة', en: 'Resident' },
  volunteer: { ar: 'متطوع الحي', en: 'Volunteer' },
  supervisor: { ar: 'مشرف الحي', en: 'Neighborhood Supervisor' },
};

export const APPROVAL_LABELS: Record<ApprovalStatus, { ar: string; en: string }> = {
  pending: { ar: 'بانتظار موافقة المشرف', en: 'Pending Approval' },
  approved: { ar: 'عضوية معتمدة', en: 'Approved Member' },
  rejected: { ar: 'مرفوض', en: 'Declined' },
};

export const STATUS_LABELS: Record<ItemStatus, { ar: string; en: string }> = {
  open: { ar: 'متاح', en: 'Open' },
  accepted: { ar: 'قيد التنفيذ', en: 'In Progress' },
  completed: { ar: 'مكتمل', en: 'Completed' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
};

export const ITEM_KIND_LABELS: Record<ItemKind, { ar: string; en: string }> = {
  help: { ar: 'طلب مساعدة', en: 'Help Request' },
  purchase: { ar: 'طلب شراء', en: 'Purchase Order' },
  food_drop: { ar: 'طعام ووجبات منزلية', en: 'Home-Cooked Food' },
  cake_drop: { ar: 'كيك ومخبوزات', en: 'Cake & Baked Goods' },
  parcel_drop: { ar: 'توصيل طرد أو أمانة', en: 'Parcel Drop-off' },
};

export const CATEGORY_LABELS: Record<HelpCategory, { ar: string; en: string }> = {
  grocery: { ar: 'تسوق وبقالة', en: 'Groceries' },
  medicine: { ar: 'دواء وصيدلية', en: 'Pharmacy' },
  repair: { ar: 'صيانة منزلية', en: 'Home Repair' },
  escort: { ar: 'مرافقة ومشوار', en: 'Escort & Transit' },
  companion: { ar: 'زيارة وحديث', en: 'Companionship' },
  delivery: { ar: 'توصيل محلي', en: 'Local Delivery' },
  meal: { ar: 'وجبة منزلية', en: 'Meal Sharing' },
  cake: { ar: 'كيك وحلويات', en: 'Cake & Pastry' },
  parcel: { ar: 'طرد / شحنة', en: 'Parcel Drop-off' },
};

export const POST_TYPE_LABELS: Record<PostType, { ar: string; en: string }> = {
  post: { ar: 'منشور مجتمعي', en: 'Community Post' },
  invite: { ar: 'دعوة أو فعالية', en: 'Event Invite' },
  notice: { ar: 'إشعار رسمي من المشرف', en: 'Official Notice' },
  story: { ar: 'قصة مؤثرة', en: 'Community Story' },
};

export function getRoleLabel(role: UserRole, lang: Language): string {
  return lang === 'ar' ? ROLE_LABELS[role].ar : ROLE_LABELS[role].en;
}

export function getApprovalLabel(status: ApprovalStatus, lang: Language): string {
  return lang === 'ar' ? APPROVAL_LABELS[status].ar : APPROVAL_LABELS[status].en;
}

export function getItemStatusLabel(status: ItemStatus, lang: Language): string {
  return lang === 'ar' ? STATUS_LABELS[status].ar : STATUS_LABELS[status].en;
}

export function getItemKindLabel(kind: ItemKind, lang: Language): string {
  return lang === 'ar' ? ITEM_KIND_LABELS[kind].ar : ITEM_KIND_LABELS[kind].en;
}

export function getCategoryLabel(category: HelpCategory, lang: Language): string {
  return lang === 'ar' ? CATEGORY_LABELS[category].ar : CATEGORY_LABELS[category].en;
}

export function getPostTypeLabel(type: PostType, lang: Language): string {
  return lang === 'ar' ? POST_TYPE_LABELS[type].ar : POST_TYPE_LABELS[type].en;
}
