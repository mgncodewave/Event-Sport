import { officialContact } from "@/config/contact";

/**
 * What every outgoing message carries (SEC-27): one sender name, the official channels, the page that tells people how to
 * recognise our messages. Single source: never repeat them in a template.
 * The SMS sender identifier and the e-mail sending address are configured at the provider and still to be validated
 * (D-109); the name below is the signature printed in the text itself.
 */
export const notificationSender = {
  name: "Events Sporting",
  /** Public page "Comment reconnaître nos messages" (annexe E of the security sheet). */
  recognisePath: "/messages-officiels",
  contact: officialContact,
} as const;

/** WhatsApp is out of the MVP (V1): only the type exists, so a channel can be added without touching the business rules. */
export type NotificationChannelName = "sms" | "email" | "whatsapp";
