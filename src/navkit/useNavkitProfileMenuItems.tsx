/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { ProfileMenuItem } from "@taruvi/navkit";
import { Auth } from "@taruvi/sdk";
import { taruviClient } from "../taruviClient";
import { taruviAuthProvider } from "../providers/refineProviders";
import { nipRoleLabel, type NipRoleLabel } from "../lib/useNipAccess";

// Helpdesk destination for the "Report an issue" item. Change here if the
// support URL moves. Do NOT move this to an env var — it is the same for all apps.
const SUPPORT_TICKET_URL = "https://support.taruvi.app/";

/**
 * The signed-in person's NIP role. Navkit sits outside <Refine>, so this reads the identity from the auth
 * provider directly, only once a session token exists, and again when the window regains focus (a Super Admin
 * may have changed the role meanwhile).
 */
function useRoleLabel(): NipRoleLabel | null {
  const [label, setLabel] = useState<NipRoleLabel | null>(null);
  useEffect(() => {
    let alive = true;
    const auth = new Auth(taruviClient);
    const load = () => {
      if (!auth.hasToken()) return; // not signed in yet: no protected call
      Promise.resolve(taruviAuthProvider.getIdentity?.())
        .then((identity: any) => alive && setLabel(identity ? nipRoleLabel(identity) : null))
        .catch(() => undefined); // the menu simply shows no role line
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      window.removeEventListener("focus", load);
    };
  }, []);
  return label;
}

/**
 * Custom entries for the Navkit profile menu (avatar dropdown).
 * Items appear after Dark Mode and before Logout (which Navkit renders itself).
 *
 * "Report an issue" ships by default for internal Taruvi apps — don't remove
 * it without confirming the app doesn't need it. Add more items to the
 * returned array as needed; each needs a unique `title`, an `icon`, and a
 * `callBackFunc`.
 */
export function useNavkitProfileMenuItems(): ProfileMenuItem[] {
  const navigate = useNavigate();
  const role = useRoleLabel();
  return useMemo(() => {
    const items: ProfileMenuItem[] = [];
    if (role) {
      // Navkit menu items are plain buttons, so the role is one; it opens the help guide, which explains each role.
      items.push({
        title: `Role: ${role}`,
        icon: <FontAwesomeIcon icon={["fas", "id-badge"]} />,
        callBackFunc: () => navigate("/help"),
      });
    }
    items.push({
      title: "Report an issue",
      // `fas`/`far` are registered globally by Navkit, so the string form works.
      icon: <FontAwesomeIcon icon={["fas", "comments"]} />,
      callBackFunc: () => {
        window.open(SUPPORT_TICKET_URL, "_blank", "noopener,noreferrer");
      },
    });
    return items;
  }, [role, navigate]);
}
