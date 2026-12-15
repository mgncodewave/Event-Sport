import { notificationSender } from "@/config/notifications";
import { APP_TIME_ZONE, daysUntil, formatDay, formatTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";

/**
 * Notification texts (P10, doc 01 §7, charte). Rules the tests enforce:
 *   - no emoji; short sentences; nothing typed in that belongs to an event (name, place, date, amount, link: variables);
 *   - informal voice for the participant ("tu"), formal voice for a parent or guardian ("vous");
 *   - the SMS is the same text turned into plain GSM-7 characters (one segment = 160 characters when the variables are
 *     reasonable), always ending with the single sender name.
 * The texts are submitted to the communication team for validation of the tone (ARRÊT P10, D-109).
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
  | "event.cancelled"
  | EmailKind;

/** Lot E1: messages sent in the account and by e-mail only (no SMS). Organizer, admin and security texts use "vous". */
export type EmailKind =
  | "registration.rejected"
  | "documents.validated"
  | "payment.instructions"
  | "payment.declared"
  | "payment.rejected"
  | "payment.needs_info"
  | "organizer.registration_new"
  | "organizer.documents_pending"
  | "organizer.payment_declared"
  | "organizer.registration_stale"
  | "organizer.capacity"
  | "organizer.event_published"
  | "admin.organizer_pending"
  | "security.login"
  | "security.password_changed"
  | "security.mfa_enabled"
  | "security.mfa_disabled"
  | "security.email_verification_required"
  | "security.email_changed"
  | "organizer.application_approved"
  | "organizer.application_rejected";

export const emailKinds: readonly EmailKind[] = [
  "registration.rejected",
  "documents.validated",
  "payment.instructions",
  "payment.declared",
  "payment.rejected",
  "payment.needs_info",
  "organizer.registration_new",
  "organizer.documents_pending",
  "organizer.payment_declared",
  "organizer.registration_stale",
  "organizer.capacity",
  "organizer.event_published",
  "admin.organizer_pending",
  "security.login",
  "security.password_changed",
  "security.mfa_enabled",
  "security.mfa_disabled",
  "security.email_verification_required",
  "security.email_changed",
  "organizer.application_approved",
  "organizer.application_rejected",
];

/** Kinds that also leave by SMS (P10): their texts fit one segment. */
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
  /** Grouped organizer e-mail: how many facts it covers. */
  count?: number;
  /** Capacity message: the category label and the threshold reached. */
  category?: string | null;
  percent?: number | null;
  /** E3: organization named in an organizer application. */
  organization?: string | null;
}

export interface RenderInput {
  kind: NotificationKind;
  audience: Audience;
  vars: NotificationVars;
  /** Public address of the application, no trailing slash. */
  baseUrl: string;
  /** The time the message is written: "demain" or "aujourd'hui" in a J-1 reminder. */
  now: Date;
  /** Screen the e-mail links to (lot E1): the file, or the event in the back-office. */
  registrationId?: string | null;
  eventId?: string | null;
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
    case "registration.rejected":
      return {
        title: "Inscription refusée",
        link: true,
        lines: [
          tuVous(a, `${e} : ton inscription n'est pas retenue.`, `${e} : l'inscription de ${p} n'est pas retenue.`),
          `Motif : ${vars.reason?.trim() || tuVous(a, "voir ton dossier", "voir le dossier")}.`,
        ],
      };
    case "documents.validated":
      return {
        title: "Document validé",
        link: true,
        lines: [`${e} : ${documentLabels[vars.docType ?? ""] ?? "document"} validé.`],
      };
    case "payment.instructions":
      return {
        title: "Instructions de paiement",
        link: true,
        lines: [
          tuVous(
            a,
            `${e} : les instructions pour payer ${formatFcfa(vars.amount)} sont dans ton espace.`,
            `${e} : les instructions pour payer ${formatFcfa(vars.amount)} pour ${p} sont dans votre espace.`,
          ),
        ],
      };
    case "payment.declared":
      return {
        title: "Paiement déclaré",
        link: true,
        lines: [
          tuVous(
            a,
            `${e} : ta déclaration de paiement est bien reçue.`,
            `${e} : la déclaration de paiement pour ${p} est bien reçue.`,
          ),
          "Ce n'est pas encore une confirmation : l'organisateur vérifie qu'il a reçu l'argent.",
        ],
      };
    case "payment.rejected":
      return {
        title: "Paiement non confirmé",
        link: true,
        lines: [
          tuVous(a, `${e} : ton paiement n'est pas confirmé.`, `${e} : le paiement pour ${p} n'est pas confirmé.`),
          `Motif : ${vars.reason?.trim() || tuVous(a, "voir ton dossier", "voir le dossier")}.`,
        ],
      };
    case "payment.needs_info":
      return {
        title: "Complément demandé",
        link: true,
        lines: [
          tuVous(
            a,
            `${e} : l'organisateur a besoin d'une précision sur ton paiement.`,
            `${e} : l'organisateur a besoin d'une précision sur le paiement pour ${p}.`,
          ),
          `Message : ${vars.reason?.trim() || tuVous(a, "voir ton dossier", "voir le dossier")}.`,
        ],
      };
    case "organizer.registration_new": {
      const n = vars.count ?? 1;
      return {
        title: "Nouvelles inscriptions",
        link: true,
        lines: [n > 1 ? `${e} : ${n} nouvelles inscriptions.` : `${e} : une nouvelle inscription.`],
      };
    }
    case "organizer.documents_pending": {
      const n = vars.count ?? 1;
      return {
        title: "Documents à vérifier",
        link: true,
        lines: [
          n > 1 ? `${e} : ${n} dossiers attendent votre vérification.` : `${e} : un dossier attend votre vérification.`,
        ],
      };
    }
    case "organizer.payment_declared":
      return {
        title: "Paiement à vérifier",
        link: true,
        lines: [
          `${e} : un participant déclare avoir payé ${formatFcfa(vars.amount)}.`,
          "Vérifiez la réception sur votre téléphone avant de confirmer.",
        ],
      };
    case "organizer.registration_stale": {
      const n = vars.count ?? 1;
      return {
        title: "Dossiers en attente",
        link: true,
        lines: [
          n > 1
            ? `${e} : ${n} dossiers attendent depuis plus de 48 heures.`
            : `${e} : un dossier attend depuis plus de 48 heures.`,
        ],
      };
    }
    case "organizer.capacity":
      return {
        title: (vars.percent ?? 0) >= 100 ? "Catégorie complète" : "Catégorie presque complète",
        link: true,
        lines: [`${e} : la catégorie ${fit(vars.category ?? "", 40)} est remplie à ${vars.percent ?? 0} %.`],
      };
    case "organizer.event_published":
      return { title: "Événement publié", link: true, lines: [`${e} est publié. Les inscriptions sont ouvertes.`] };
    case "admin.organizer_pending":
      return {
        title: "Organisateur à valider",
        link: true,
        lines: ["Un nouvel organisateur attend votre validation."],
      };
    case "security.login":
      return {
        title: "Nouvelle connexion",
        link: false,
        lines: [
          "Une connexion à votre compte vient d'avoir lieu.",
          "Si ce n'est pas vous, contactez-nous tout de suite.",
        ],
      };
    case "security.password_changed":
      return {
        title: "Mot de passe modifié",
        link: false,
        lines: [
          "Le mot de passe de votre compte vient d'être modifié.",
          "Si ce n'est pas vous, contactez-nous tout de suite.",
        ],
      };
    case "security.mfa_enabled":
      return {
        title: "Double vérification activée",
        link: false,
        lines: [
          "La double vérification de votre compte est activée.",
          "Si ce n'est pas vous, contactez-nous tout de suite.",
        ],
      };
    case "security.mfa_disabled":
      return {
        title: "Double vérification désactivée",
        link: false,
        lines: [
          "La double vérification de votre compte est désactivée.",
          "Si ce n'est pas vous, contactez-nous tout de suite.",
        ],
      };
    case "security.email_verification_required":
      return {
        title: "Vérifiez votre adresse e-mail",
        link: true,
        lines: [
          "L'espace organisateur demande désormais une adresse e-mail vérifiée.",
          `Vérifiez la vôtre avant le ${deadline(vars.until)} : après cette date, l'espace organisateur restera fermé jusqu'à la vérification.`,
        ],
      };
    case "security.email_changed":
      return {
        title: "Adresse e-mail modifiée",
        link: false,
        lines: [
          "L'adresse e-mail de votre compte vient d'être modifiée.",
          "Si ce n'est pas vous, contactez-nous tout de suite.",
        ],
      };
    case "organizer.application_approved":
      return {
        title: "Demande d'organisateur acceptée",
        link: true,
        lines: [
          `Votre espace organisateur${vars.organization ? ` pour ${fit(vars.organization, 60)}` : ""} est ouvert.`,
          "Connectez-vous avec votre adresse e-mail et votre mot de passe, puis activez la double vérification.",
        ],
      };
    case "organizer.application_rejected":
      return {
        title: "Demande d'organisateur refusée",
        link: false,
        lines: [
          "Votre demande d'espace organisateur n'a pas été acceptée.",
          ...(vars.reason ? [`Motif : ${fit(vars.reason, 300)}`] : []),
          "Pour en parler, répondez à ce message ou contactez-nous.",
        ],
      };
  }
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The whole message in both channels. Pure: the same input always gives the same text. */
const linkify = (text: string, color: string) =>
  escapeHtml(text).replace(/(https:\/\/[^\s<]+)/g, `<a href="$1" style="color:${color}">$1</a>`);

/**
 * Light e-mail layout (well under 30 KB): a night-green band with the sender name and the lime line of the brand, a white
 * card, one button to the screen concerned, the help lines in small print. Tables and inline styles only (mail clients);
 * every text is escaped.
 */
export function emailHtml(m: {
  title: string;
  lines: string[];
  link: string | null;
  help: string[];
  signature: string;
  button?: string;
}): string {
  const p = (text: string) => `<p style="margin:0 0 14px">${linkify(text, "#14532d")}</p>`;
  const button = m.link
    ? `<p style="margin:22px 0 6px"><a href="${escapeHtml(m.link)}" style="display:inline-block;background:#b8f23b;color:#0b1714;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:999px">${escapeHtml(m.button ?? "Voir le détail")}</a></p>`
    : "";
  const small = m.help.map((line) => `<p style="margin:0 0 8px">${linkify(line, "#3f5a50")}</p>`).join("");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(m.title)}</title></head><body style="margin:0;padding:0;background:#eef1ea;font-family:Arial,Helvetica,sans-serif;color:#0b1714"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1ea"><tr><td align="center" style="padding:16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td style="background:#0b1714;color:#ffffff;padding:18px 24px;border-radius:16px 16px 0 0;font-weight:bold;font-size:17px;letter-spacing:.02em">${escapeHtml(notificationSender.name)}</td></tr><tr><td style="height:4px;background:#b8f23b;font-size:0;line-height:0">&nbsp;</td></tr><tr><td style="background:#ffffff;padding:24px;font-size:16px;line-height:1.55;border-radius:0 0 16px 16px"><h1 style="margin:0 0 16px;font-size:22px;line-height:1.25">${escapeHtml(m.title)}</h1>${m.lines.map(p).join("")}${button}<p style="margin:18px 0 0">${escapeHtml(m.signature)}</p></td></tr><tr><td style="padding:16px 8px;font-size:13px;line-height:1.5;color:#3f5a50">${small}</td></tr></table></td></tr></table></body></html>`;
}

/** Screen the e-mail opens: the file for a participant, the event (or its documents) in the back-office. */
function deepLink({ kind, registrationId, eventId }: RenderInput, base: string): string {
  if (kind.startsWith("admin.")) return `${base}/staff/administration`;
  if (kind === "security.email_verification_required") return `${base}/staff/verifier-email`;
  if (kind === "organizer.application_approved") return `${base}/staff/connexion`;
  if (kind === "organizer.payment_declared" && eventId)
    return `${base}/staff/paiements/a-verifier?evenement=${eventId}`;
  if (kind.startsWith("organizer.") && eventId) {
    const documents = kind === "organizer.documents_pending" || kind === "organizer.registration_stale";
    return `${base}/staff/evenements/${eventId}${documents ? "/documents" : ""}`;
  }
  if (registrationId) return `${base}/inscriptions/${registrationId}`;
  return `${base}/inscriptions`;
}

export function renderNotification(input: RenderInput): RenderedNotification {
  const content = body(input, true);
  const full = body(input, false);
  const base = input.baseUrl.replace(/\/$/, "");
  const link = `${base}/inscriptions`;
  const signature = `${notificationSender.name}.`;

  const sms = toGsm7([`${content.title}.`, ...content.lines, ...(content.link ? [link] : []), signature].join(" "));

  const subject = input.vars.event ? `${content.title} : ${input.vars.event}` : content.title;
  const recognise = `${base}${notificationSender.recognisePath}`;
  const contact = notificationSender.contact;
  const target = deepLink(input, base);
  const help = [
    `Une question ? ${contact.phoneDisplay} ou ${contact.email}.`,
    `Nous ne vous demanderons jamais votre code PIN Mobile Money ni le code de connexion reçu par SMS. Comment reconnaître nos messages : ${recognise}`,
  ];
  const text = [...full.lines, ...(content.link ? [`Mon espace : ${target}`] : []), ...help, signature].join("\n\n");
  const html = emailHtml({
    title: content.title,
    lines: full.lines,
    link: content.link ? target : null,
    help,
    signature,
  });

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
