import { officialContact } from "@/config/contact";
import { notificationSender } from "@/config/notifications";
import { emailHtml } from "@/messages/notifications";
import type { EmailMessage } from "./provider";

/**
 * E-mail templates. E-mail clients (Gmail, Outlook, phone apps) ignore stylesheets and CSS variables, so the charte
 * colours are written here once, inline, in tables: the only layout every client renders the same way.
 * Same rules as the SMS (doc 09 §6.1): organisation name, "never share this code", no link to click to sign in.
 */
/** Events Sporting brand colours (D-094), kept under their former names to limit the diff of this template. */
const C = {
  navy: "#0B1714",
  royal: "#1D6B3A",
  green: "#B8F23B",
  gold: "#FF704D",
  blue: "#1D6B3A",
  mist: "#F7F8F4",
  line: "#DDE3D8",
  muted: "#4F5A55",
  warningBg: "#FFF6DD",
  warning: "#8A5A00",
} as const;

const FONT = "'Poppins', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export interface LoginCodeEmailOptions {
  code: string;
  /** Absolute site address, for the logo (e-mails cannot load relative images). */
  appUrl: string;
  /** Minutes the code stays valid (doc 09 §6.1: 10 minutes). */
  validityMinutes?: number;
}

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** wa.me link with a pre-filled first message. */
export function whatsappLink(): string {
  const text = encodeURIComponent("Bonjour Events Sporting, je souhaite avoir des informations.");
  return `https://wa.me/${officialContact.phoneE164.replace("+", "")}?text=${text}`;
}

export function loginCodeEmail(to: string, options: LoginCodeEmailOptions): EmailMessage {
  const { code, appUrl, validityMinutes = 10 } = options;
  const name = "Events Sporting";
  const slogan = "Anticiper. Organiser. Réussir.";
  if (!/^\d{6}$/.test(code)) throw new Error("login code must be 6 digits");
  const base = appUrl.replace(/\/+$/, "");
  const subject = `${code} est ton code Events Sporting`;
  const digits = code
    .split("")
    .map(
      (digit) =>
        `<td style="padding:0 3px"><div style="width:42px;height:56px;line-height:56px;border-radius:12px;background:${C.mist};border:1px solid ${C.line};font-family:${FONT};font-size:30px;font-weight:700;color:${C.navy};text-align:center">${digit}</div></td>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#E7EEFB">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Ton code de connexion : ${code}. Valable ${validityMinutes} minutes. Ne le communique à personne.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#E7EEFB">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid ${C.line}">
  <tr><td style="background:${C.navy};padding:22px 28px">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="vertical-align:middle"><img src="${base}/brand/badge-96.png" width="44" height="44" alt="Events Sporting" style="display:block;border:0"></td>
      <td style="vertical-align:middle;padding-left:12px;font-family:${FONT};color:#FFFFFF">
        <div style="font-size:22px;font-weight:800;letter-spacing:1px;text-transform:uppercase;line-height:1">Events Sporting</div>
        <div style="font-size:12px;color:#C9D3EA;padding-top:4px">${slogan}</div>
      </td>
    </tr></table>
  </td></tr>
  <tr><td style="font-size:0;line-height:0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td height="5" style="background:${C.green}"></td><td height="5" style="background:${C.gold}"></td><td height="5" style="background:${C.blue}"></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:32px 28px 8px;font-family:${FONT};color:${C.navy}">
    <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;font-weight:800">Ton code de connexion</h1>
    <p style="margin:0;font-size:16px;line-height:1.6;color:${C.navy}">Saisis ce code sur Events Sporting pour te connecter ou créer ton compte.</p>
  </td></tr>
  <tr><td align="center" style="padding:24px 16px 8px">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>${digits}</tr></table>
  </td></tr>
  <tr><td align="center" style="padding:8px 28px 24px;font-family:${FONT};font-size:14px;color:${C.muted}">
    Valable <strong style="color:${C.navy}">${validityMinutes} minutes</strong>, pour une seule connexion.
  </td></tr>
  <tr><td style="padding:0 28px 28px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.warningBg};border-radius:14px">
      <tr><td style="padding:14px 16px;font-family:${FONT};font-size:14px;line-height:1.5;color:${C.warning}">
        <strong>Ne communique jamais ce code</strong>, même à quelqu’un qui dit appeler de la part de ${name}. Notre équipe ne te le demandera jamais.
      </td></tr>
    </table>
  </td></tr>
  <tr><td style="padding:0 28px 28px;font-family:${FONT};font-size:14px;line-height:1.6;color:${C.muted}">
    Tu n’as rien demandé ? Ignore cet e-mail : sans le code, personne ne peut accéder à ton compte.
  </td></tr>
  <tr><td style="background:${C.mist};padding:20px 28px;border-top:1px solid ${C.line};font-family:${FONT};font-size:13px;line-height:1.6;color:${C.muted}">
    <strong style="color:${C.navy}">${name}</strong> · ${slogan}<br>
    Une question ? <a href="${whatsappLink()}" style="color:${C.royal};font-weight:600">Écris-nous sur WhatsApp</a> ou appelle le ${escape(officialContact.phoneDisplay)}.
  </td></tr>
</table>
<p style="margin:16px 0 0;font-family:${FONT};font-size:12px;color:${C.muted}">E-mail automatique, merci de ne pas y répondre.</p>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    name,
    "",
    `Ton code de connexion : ${code}`,
    `Valable ${validityMinutes} minutes, pour une seule connexion.`,
    "",
    `Ne communique jamais ce code, même à quelqu'un qui dit appeler de la part de ${name}.`,
    "Tu n'as rien demandé ? Ignore cet e-mail : sans le code, personne ne peut accéder à ton compte.",
    "",
    `Une question ? WhatsApp ou téléphone : ${officialContact.phoneDisplay}`,
  ].join("\n");

  return { to, subject, html, text };
}

export type AuthLinkKind = "signup" | "email_change_current" | "email_change_new";

const authTexts: Record<AuthLinkKind, { subject: string; lines: string[]; button: string }> = {
  signup: {
    subject: "Confirmez votre adresse e-mail",
    lines: [
      "Vous avez demandé un espace organisateur sur Events Sporting.",
      "Confirmez votre adresse e-mail avec le bouton ci-dessous. Le lien est valable 1 heure et ne sert qu'une fois.",
      "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : rien ne sera créé à votre nom.",
    ],
    button: "Confirmer mon adresse",
  },
  email_change_current: {
    subject: "Demande de changement de votre adresse e-mail",
    lines: [
      "Une demande de changement de l'adresse e-mail de votre compte vient d'être faite.",
      "Si c'est bien vous, confirmez avec le bouton ci-dessous : le changement n'a lieu que si les deux adresses sont confirmées.",
      "Si ce n'est pas vous, ne cliquez pas, changez votre mot de passe et contactez-nous tout de suite.",
    ],
    button: "Confirmer le changement",
  },
  email_change_new: {
    subject: "Confirmez votre nouvelle adresse e-mail",
    lines: [
      "Cette adresse va devenir celle de votre compte Events Sporting.",
      "Confirmez-la avec le bouton ci-dessous. Le lien est valable 1 heure et ne sert qu'une fois.",
    ],
    button: "Confirmer cette adresse",
  },
};

/**
 * E3: e-mails with a confirmation link (sign-up of an organizer, change of address). Same layout as the notifications.
 * The link carries only the one-time token hash, never the address; it works on any device.
 */
export function authLinkEmail(to: string, kind: AuthLinkKind, link: string): EmailMessage {
  const t = authTexts[kind];
  const help = [
    `Une question ? ${notificationSender.contact.phoneDisplay} ou ${notificationSender.contact.email}.`,
    "Nous ne vous demanderons jamais votre mot de passe ni votre code de double vérification.",
  ];
  const signature = `${notificationSender.name}.`;
  return {
    to,
    subject: t.subject,
    html: emailHtml({ title: t.subject, lines: t.lines, link, help, signature, button: t.button }),
    text: [...t.lines, link, ...help, signature].join("\n\n"),
  };
}
