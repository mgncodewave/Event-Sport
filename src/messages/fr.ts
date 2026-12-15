/** Every section, for server code and tests. Client code imports the sections it needs (see sec_*) so the bundle stays small (E5). */
import { sec_app } from "./sections/app";
import { sec_home } from "./sections/home";
import { sec_thanks } from "./sections/thanks";
import { sec_og } from "./sections/og";
import { sec_consent } from "./sections/consent";
import { sec_footer } from "./sections/footer";
import { sec_catalog } from "./sections/catalog";
import { sec_event } from "./sections/event";
import { sec_legal } from "./sections/legal";
import { sec_notFound } from "./sections/notFound";
import { sec_errors } from "./sections/errors";
import { sec_registrationStatus } from "./sections/registrationStatus";
import { sec_registration } from "./sections/registration";
import { sec_tickets } from "./sections/tickets";
import { sec_payments } from "./sections/payments";
import { sec_auth } from "./sections/auth";
import { sec_profile } from "./sections/profile";
import { sec_staff } from "./sections/staff";
import { sec_phoneChange } from "./sections/phoneChange";
import { sec_events } from "./sections/events";
import { sec_documents } from "./sections/documents";
import { sec_door } from "./sections/door";
import { sec_checkinAdmin } from "./sections/checkinAdmin";
import { sec_notifications } from "./sections/notifications";
import { sec_help } from "./sections/help";
import { sec_form } from "./sections/form";
import { sec_ui } from "./sections/ui";
import { sec_styleguide } from "./sections/styleguide";
import { sec_participantsAdmin } from "./sections/participantsAdmin";
import { sec_risksAdmin } from "./sections/risksAdmin";
import { sec_accountsAdmin } from "./sections/accountsAdmin";
import { sec_adminConsole } from "./sections/adminConsole";
import { sec_orgTeam } from "./sections/orgTeam";
export const messages = {
  app: sec_app,
  home: sec_home,
  thanks: sec_thanks,
  og: sec_og,
  consent: sec_consent,
  footer: sec_footer,
  catalog: sec_catalog,
  event: sec_event,
  legal: sec_legal,
  notFound: sec_notFound,
  errors: sec_errors,
  registrationStatus: sec_registrationStatus,
  registration: sec_registration,
  tickets: sec_tickets,
  payments: sec_payments,
  auth: sec_auth,
  profile: sec_profile,
  staff: sec_staff,
  phoneChange: sec_phoneChange,
  events: sec_events,
  documents: sec_documents,
  door: sec_door,
  checkinAdmin: sec_checkinAdmin,
  notifications: sec_notifications,
  form: sec_form,
  ui: sec_ui,
  styleguide: sec_styleguide,
  participantsAdmin: sec_participantsAdmin,
  risksAdmin: sec_risksAdmin,
  accountsAdmin: sec_accountsAdmin,
  adminConsole: sec_adminConsole,
  orgTeam: sec_orgTeam,
  help: sec_help,
} as const;

export type Messages = typeof messages;
