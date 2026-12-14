import type { Widen } from "../define";
import { activity } from "./activity";
import { aiLab } from "./aiLab";
import { assignments } from "./assignments";
import { catalog } from "./catalog";
import { common } from "./common";
import { dashboard } from "./dashboard";
import { doctorWorkspace } from "./doctorWorkspace";
import { doctors } from "./doctors";
import { facilities } from "./facilities";
import { patientAuth } from "./patientAuth";
import { patientPortal } from "./patientPortal";
import { patients } from "./patients";
import { profile } from "./profile";
import { queue } from "./queue";
import { roles } from "./roles";
import { scanner } from "./scanner";
import { services } from "./services";
import { shell } from "./shell";
import { simulation } from "./simulation";
import { status } from "./status";
import { toasts } from "./toasts";

const modules = { activity, aiLab, assignments, catalog, common, dashboard, doctorWorkspace, doctors, facilities, patientAuth, patientPortal, patients, profile, queue, roles, scanner, services, shell, simulation, status, toasts };

type Modules = typeof modules;
export type Messages = { [K in keyof Modules]: Widen<Modules[K]["en"]> };

function pick(locale: "en" | "vi"): Messages {
  return Object.fromEntries(Object.entries(modules).map(([key, value]) => [key, value[locale]])) as Messages;
}

/** Both dictionaries share one structure; Vietnamese is checked against English at compile time. */
export const messages: Record<"en" | "vi", Messages> = { en: pick("en"), vi: pick("vi") };
