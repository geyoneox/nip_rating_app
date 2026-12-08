import { useMemo } from "react";
import type { NotificationProvider, OpenNotificationParams } from "@refinedev/core";
import { useNotificationProvider } from "@refinedev/mui";

/** Plain names for the tables and resources a failed request can come from. */
const NAMES: Record<string, string> = {
  nip_runs: "runs",
  nip_vehicles: "vehicles",
  nip_validation_results: "VIN validation results",
  nip_im_items: "equipment (IM) items",
  nip_drivers: "drivers",
  nip_exports: "exports",
  nip_edit_history: "change history",
  ref_programs: "programs",
  users: "people",
  roles: "roles",
};

const nameOf = (resource: string) => NAMES[resource] ?? (resource.startsWith("ref_") ? "reference data" : resource.replace(/_/g, " "));

const meaning = (code: number | undefined) => {
  if (code === undefined || Number.isNaN(code)) return "The request did not reach the server, or the app could not make it.";
  if (code === 400) return "The server could not run this request (one of its filters or report settings was not accepted).";
  if (code === 401) return "Your session has ended. Sign in again.";
  if (code === 403) return "You do not have permission to see this.";
  if (code === 404) return "It was not found. It may have been deleted.";
  if (code === 409) return "Someone else changed it at the same time. Refresh and try again.";
  if (code === 413 || code === 414) return "The request was too large for the server.";
  if (code === 429) return "Too many requests. Wait a moment and try again.";
  if (code >= 500) return "The server had a problem. Try again in a minute.";
  return "The server refused the request.";
};

// Server texts that say nothing more than the status line, so they are not repeated.
const GENERIC = /^(query error|error|bad request|request failed.*|network error)$/i;

/**
 * Refine's default error popup shows the raw server text ("Query error") over
 * "Error (status code: 400)". This rewrites it to say what failed, what the
 * code means and what to do, and keeps the technical detail at the end.
 */
export const clarify = (p: OpenNotificationParams): OpenNotificationParams => {
  // Refine's keys look like "nip_runs-useList-notification" or "users-useOne-notification".
  const m = /^(.+?)-(use[A-Za-z]+)-notification$/.exec(p.key ?? "");
  const code = Number(/status code: (\d+)/i.exec(p.message ?? "")?.[1]);
  const raw = typeof p.description === "string" ? p.description.trim() : "";
  if (!m && !/status code/i.test(p.message ?? "")) return p; // our own messages: leave as written

  const what = m ? nameOf(m[1]) : "data";
  const writing = m ? /^use(Create|Update|Delete|CustomMutation)/.test(m[2]) : false;
  const title = writing ? `Couldn't save ${what}` : `Couldn't load ${what}`;
  const detail = raw && !GENERIC.test(raw) ? ` Server said: ${raw}.` : "";
  const ref = [Number.isFinite(code) ? `code ${code}` : null, m ? m[1] : null].filter(Boolean).join(", ");

  // eslint-disable-next-line no-console
  console.warn("[request failed]", { key: p.key, status: Number.isFinite(code) ? code : undefined, serverMessage: raw });

  return {
    ...p,
    // In the MUI snackbar the description is the bold first line and the message the line under it.
    description: title,
    message: `${meaning(Number.isFinite(code) ? code : undefined)}${detail} If it keeps happening, tell your admin${ref ? ` (${ref})` : ""}.`,
  };
};

/** The MUI notification provider with clearer error popups. */
export const useClearNotificationProvider = (): NotificationProvider => {
  const base = useNotificationProvider();
  return useMemo(() => ({ ...base, open: (p: OpenNotificationParams) => base.open(p.type === "error" ? clarify(p) : p) }), [base]);
};
