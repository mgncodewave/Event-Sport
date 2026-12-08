import { notificationSender } from "@/config/notifications";
import { APP_TIME_ZONE, daysUntil, formatDay, formatTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";

/**
 * Notification texts (P10, doc 01 §7, charte). Rules the tests enforce:
 *   - no emoji; short sentences; nothing typed in that belongs to an event (name, place, date, amount, link: variables);
 *   - informal voice for the participant ("tu"), formal voice for a parent or guardian ("vous");
 *   - the SMS is the same text turned into plain GSM-7 characters (one segment = 160 characters when the variables are
 *     reasonable), always ending with the single sender name.
 * The texts are submitted to the communication team for validation of the tone (ARRÊT P10, D-110).
 */

export type NotificationKind =
  | "seat.reserved"
  | "registration.received"
  | "payment.confirmed"
  | "payment.failed"
  | "payment.expired"
  | "documents.refused"
  | "registration.validated"
  | "reminder.j7"
  | "reminder.j3"
  | "reminder.j1"
  | "event.changed"
  | "event.cancelled";

export const notificationKinds: readonly NotificationKind[] = [
  "seat.reserved",
  "registration.received",
  "payment.confirmed",
  "payment.failed",
  "payment.expired",
  "documents.refused",
  "registration.validated",
  "reminder.j7",
  "reminder.j3",
  "reminder.j1",
  "event.changed",
  "event.cancelled",
];

export type Audience = "self" | "guardian";

/** What the database captured when the message was queued. */
export interface NotificationVars {
  event: string;
  venue: string;
  startsAt: Date | null;
  /** First name of the participant (named in messages to a parent). */
  person: string;
  amount: number;
  until: Date | null;
  cash: boolean;
  reason: string | null;
  docType: string | null;
  missing: "payment" | "documents" | null;
}

export interface RenderInput {
  kind: NotificationKind;
  audience: Audience;
  vars: NotificationVars;
  /** Public address of the application, no trailing slash. */
  baseUrl: string;
  /** The time the message is written: "demain" or "aujourd'hui" in a J-1 reminder. */
  now: Date;
}

export interface RenderedNotification {
  title: string;
  sms: string;
  email: { subject: string; text: string; html: string };
}

const reasonLabels: Record<string, string> = {
  unreadable: "illisible",
  wrong_document: "mauvais document",
  name_mismatch: "le nom ne correspond pas",
  birth_date_mismatch: "date de naissance différente",
  expired: "document expiré",
  signature_missing: "signature manquante",
  incomplete: "document incomplet",
};

const documentLabels: Record<string, string> = {
  identity: "pièce d'identité",
  parental_authorization: "autorisation parentale",
  medical_certificate: "certificat médical",
  photo: "photo",
};

/** Cuts a long name or place so the SMS stays short; the e-mail keeps the whole text. */
function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const atWord = cut.lastIndexOf(" ");
  return `${(atWord > max / 2 ? cut.slice(0, atWord) : cut).trimEnd()}...`;
}

/** Characters of the basic GSM-7 alphabet: anything else turns one SMS into UCS-2 (70 characters per segment). */
const GSM7 = /^[A-Za-z0-9 @£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà]*$/;
export function isGsm7(text: string): boolean {
  return GSM7.test(text);
}

const REPLACEMENTS: Record<string, string> = {
  "’": "'",
  "‘": "'",
  "«": '"',
  "»": '"',
  "“": '"',
  "”": '"',
  "–": "-",
  "—": "-",
  "…": "...",
  œ: "oe",
  Œ: "OE",
  " ": " ",
  " ": " ",
  "·": "-",
};

/** The same text in plain GSM-7: accents the alphabet lacks (ê, â, î, ô, û, ï and the lower-case ç) lose their mark, the rest is dropped. */
export function toGsm7(text: string): string {
  let out = "";
  for (const char of text) {
    if (GSM7.test(char)) {
      out += char;
      continue;
    }
    const mapped = REPLACEMENTS[char];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    out += char.normalize("NFD").replace(/[̀-ͯ]/g, "");
  }
  return out.replace(/[^\x20-\x7e£$¥èéùìòÇ\nØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¤¡ÄÖÑÜ§¿äöñüà]/g, "");
}

const tuVous = (audience: Audience, tu: string, vous: string) => (audience === "self" ? tu : vous);

interface Body {
  title: string;
  /** Sentences of the message, in order, each ending with a full stop. */
  lines: string[];
  /** Whether the message ends with the link to the participant space. */
  link: boolean;
}

const dayMonth = new Intl.DateTimeFormat("fr-FR", { timeZone: APP_TIME_ZONE, day: "numeric", month: "long" });

/** "10 mars à 15:30": a deadline in the shortest readable form. */
function deadline(until: Date | null): string {
  return until ? `${dayMonth.format(until)} à ${formatTime(until)}` : "la date indiquée dans ton espace";
}

/** The date of the event: with the weekday in an e-mail ("samedi 13 mars à 10:00"), without it in an SMS ("13 mars à 10:00"). */
function when(vars: NotificationVars, short: boolean): string {
  if (!vars.startsAt) return "la date prévue";
  return short
    ? `${dayMonth.format(vars.startsAt)} à ${formatTime(vars.startsAt)}`
    : `${formatDay(vars.startsAt)} à ${formatTime(vars.startsAt)}`;
}

function body({ kind, audience: a, vars, now }: RenderInput, short: boolean): Body {
  const fit = (text: string, max: number) => (short ? clip(text, max) : text.replace(/\s+/g, " ").trim());
  const e = fit(vars.event, 28);
  const p = fit(vars.person, 18);
  const place = fit(vars.venue, 28);
  const date = when(vars, short);
  const missing =
    vars.missing === "payment"
      ? tuVous(a, "payer", "régler le paiement")
      : tuVous(a, "déposer tes documents", `déposer les documents de ${p}`);

  switch (kind) {
    case "seat.reserved":
      return {
        title: "Place réservée",
        link: !vars.cash,
        lines: [
          vars.cash
            ? tuVous(
                a,
                `${e} : règle au guichet avant ${deadline(vars.until)} pour garder ta place.`,
                `${e} : place de ${p} gardée. Merci de régler au guichet avant ${deadline(vars.until)}.`,
              )
            : tuVous(
                a,
                `${e} : paie avant ${deadline(vars.until)} pour garder ta place.`,
                `${e} : place de ${p} gardée. Merci de payer avant ${deadline(vars.until)}.`,
              ),
        ],
      };
    case "registration.received":
      return {
        title: "Dossier reçu",
        link: false,
        lines: [
          tuVous(
            a,
            `${e} : tes pièces sont bien reçues, nous les vérifions.`,
            `${e} : les pièces de ${p} sont bien reçues, nous les vérifions.`,
          ),
        ],
      };
    case "payment.confirmed":
      return vars.amount > 0
        ? {
            title: "Paiement confirmé",
            link: true,
            lines: [
              tuVous(
                a,
                `${e} : ton paiement de ${formatFcfa(vars.amount)} est bien reçu.`,
                `${e} : paiement de ${formatFcfa(vars.amount)} pour ${p} bien reçu. Merci.`,
              ),
            ],
          }
        : {
            title: "Inscription confirmée",
            link: true,
            lines: [
              tuVous(a, `${e} : ton inscription est enregistrée.`, `${e} : l'inscription de ${p} est enregistrée.`),
            ],
          };
    case "payment.failed":
      return {
        title: "Paiement échoué",
        link: true,
        lines: [
          tuVous(
            a,
            `${e} : ton paiement n'a pas abouti. Reprends-le ici.`,
            `${e} : le paiement pour ${p} n'a pas abouti. Reprenez-le ici.`,
          ),
        ],
      };
    case "payment.expired":
      return {
        title: "Paiement expiré",
        link: true,
        lines: [
          tuVous(
            a,
            `${e} : ta demande de paiement a expiré. Ta place est gardée si possible.`,
            `${e} : le paiement pour ${p} a expiré. La place est gardée si possible.`,
          ),
        ],
      };
    case "documents.refused": {
      const doc = documentLabels[vars.docType ?? ""] ?? "document";
      const reason = vars.reason ? reasonLabels[vars.reason] : undefined;
      return {
        title: "Document refusé",
        link: true,
        lines: [
          tuVous(a, `${e} : ${doc} à déposer de nouveau.`, `${e} : ${p}, ${doc} à redéposer.`),
          `Motif : ${reason ?? tuVous(a, "voir ton dossier", "voir le dossier")}.`,
        ],
      };
    }
    case "registration.validated":
      return {
        title: "Dossier validé",
        link: true,
        lines: [tuVous(a, `${e} : ton billet est actif.`, `${e} : billet de ${p} actif.`), `Le ${date}, ${place}.`],
      };
    case "reminder.j7":
    case "reminder.j3":
      return {
        title: kind === "reminder.j7" ? "Rappel" : "Rappel J-3",
        link: true,
        lines: [`${e}, le ${date}.`, tuVous(a, `Il te reste à ${missing}.`, `Il reste à ${missing}.`)],
      };
    case "reminder.j1": {
      const day = vars.startsAt && daysUntil(vars.startsAt, now) <= 0 ? "aujourd'hui" : "demain";
      const time = vars.startsAt ? formatTime(vars.startsAt) : "l'heure prévue";
      return {
        title: "Rappel",
        link: false,
        lines: [
          `${e} : c'est ${day}.`,
          tuVous(
            a,
            "Viens avec ton billet QR et une pièce d'identité.",
            `${p} vient avec son billet QR et une pièce d'identité.`,
          ),
          `Portes à ${time}, ${place}.`,
        ],
      };
    }
    case "event.changed":
      return {
        title: "Changement",
        link: true,
        lines: [`${e} : maintenant le ${date}, ${place}.`, "Place conservée."],
      };
    case "event.cancelled":
      return {
        title: "Annulation",
        link: true,
        lines: [`${e} est annulé.`, tuVous(a, "Tu es remboursé en totalité :", "Vous êtes remboursé en totalité :")],
      };
  }
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The whole message in both channels. Pure: the same input always gives the same text. */
export function renderNotification(input: RenderInput): RenderedNotification {
  const content = body(input, true);
  const full = body(input, false);
  const base = input.baseUrl.replace(/\/$/, "");
  const link = `${base}/inscriptions`;
  const signature = `${notificationSender.name}.`;

  const sms = toGsm7([`${content.title}.`, ...content.lines, ...(content.link ? [link] : []), signature].join(" "));

  const subject = `${content.title} : ${input.vars.event}`;
  const recognise = `${base}${notificationSender.recognisePath}`;
  const contact = notificationSender.contact;
  const paragraphs = [
    ...full.lines,
    ...(content.link ? [`Mon espace : ${link}`] : []),
    `Une question ? ${contact.phoneDisplay} ou ${contact.email}.`,
    `Nous ne vous demanderons jamais votre code PIN Mobile Money ni le code de connexion reçu par SMS. Comment reconnaître nos messages : ${recognise}`,
    signature,
  ];
  const text = paragraphs.join("\n\n");
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#0b1714;background:#f7f8f4">${[
    `<h1 style="margin:0 0 16px;font-size:22px">${escapeHtml(content.title)}</h1>`,
    ...paragraphs.map(
      (paragraph) =>
        `<p style="margin:0 0 14px">${escapeHtml(paragraph).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" style="color:#14532d">$1</a>')}</p>`,
    ),
  ].join("")}</body></html>`;

  return { title: content.title, sms, email: { subject, text, html } };
}

/** Page "Comment reconnaître nos messages" (annexe E of the security sheet). Channels come from the configuration. */
export const recogniseMessages = {
  title: "Comment reconnaître nos messages",
  intro: "Les faux messages existent. Voici comment reconnaître les nôtres.",
  points: [
    "Nos messages viennent uniquement de l'identifiant d'expéditeur et des adresses indiqués sur cette page.",
    "Nous ne vous demanderons jamais votre code PIN Mobile Money, ni le code de connexion reçu par SMS, ni un paiement par un autre moyen que ceux proposés dans l'application.",
    "Un message vous presse de payer ou de communiquer un code : ne répondez pas, et signalez-le à l'adresse de contact officielle.",
    "Les remboursements ne se négocient jamais par messagerie privée.",
  ],
  channels: {
    title: "Nos canaux officiels",
    sender: "Nom de l'expéditeur des SMS et des e-mails",
    phone: "Téléphone",
    email: "E-mail",
  },
} as const;
