/** Categories of preferences (same list as the database check). Security and payment cannot be turned off. */
export const notificationCategories = [
  "registration",
  "documents",
  "payment",
  "event",
  "reminder",
  "organizer",
  "admin",
  "security",
] as const;
export type NotificationCategory = (typeof notificationCategories)[number];
export const mandatoryCategories: readonly NotificationCategory[] = ["security", "payment"];
/** Categories shown to every account; organizer and admin only to staff. */
export const staffCategories: readonly NotificationCategory[] = ["organizer", "admin"];
