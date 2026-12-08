import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { ReactNode } from "react";
import { nipRoleLabel } from "../lib/useNipAccess";
import { taruviAuthProvider } from "../providers/refineProviders";
import { useNavkitProfileMenuItems } from "./useNavkitProfileMenuItems";

// vi.mock is hoisted above normal declarations, so the shared mock is created with vi.hoisted.
const { hasToken } = vi.hoisted(() => ({ hasToken: vi.fn() }));
vi.mock("@taruvi/sdk", async (orig) => ({
  ...(await orig<typeof import("@taruvi/sdk")>()),
  Auth: class {
    hasToken = hasToken;
  },
}));

describe("nipRoleLabel", () => {
  it.each([
    [{ roles: [{ slug: "nip_rating-super-admin", name: "Super Admin" }] }, "Super Admin"],
    [{ is_superuser: true, roles: [] }, "Super Admin"],
    [{ roles: [{ slug: "nip_rating-nip_admin" }, { slug: "nip_rating-nip_user" }] }, "Admin"],
    [{ roles: ["nip_reviewer"] }, "Reviewer"],
    [{ roles: [{ name: "nip_user" }] }, "User"],
    [{ roles: [{ slug: "other_app-admin" }] }, "No role yet"],
    [null, "No role yet"],
  ])("%o -> %s", (identity, label) => {
    expect(nipRoleLabel(identity)).toBe(label);
  });
});

describe("profile menu role item", () => {
  const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;
  const auth = taruviAuthProvider as { getIdentity?: () => Promise<unknown> };
  beforeEach(() => {
    hasToken.mockReset();
  });

  it("shows the signed-in person's role above Report an issue", async () => {
    hasToken.mockReturnValue(true);
    auth.getIdentity = vi.fn().mockResolvedValue({ roles: [{ slug: "nip_rating-nip_reviewer" }] });
    const { result } = renderHook(() => useNavkitProfileMenuItems(), { wrapper });
    await waitFor(() => expect(result.current.map((i) => i.title)).toEqual(["Role: Reviewer", "Report an issue"]));
  });

  it("makes no call and shows no role before sign-in", async () => {
    hasToken.mockReturnValue(false);
    auth.getIdentity = vi.fn();
    const { result } = renderHook(() => useNavkitProfileMenuItems(), { wrapper });
    expect(result.current.map((i) => i.title)).toEqual(["Report an issue"]);
    expect(auth.getIdentity).not.toHaveBeenCalled();
  });

  it("picks up a changed role when the window regains focus", async () => {
    hasToken.mockReturnValue(true);
    auth.getIdentity = vi.fn().mockResolvedValueOnce({ roles: ["nip_user"] }).mockResolvedValueOnce({ roles: ["nip_admin"] });
    const { result } = renderHook(() => useNavkitProfileMenuItems(), { wrapper });
    await waitFor(() => expect(result.current[0].title).toBe("Role: User"));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(result.current[0].title).toBe("Role: Admin"));
  });

  it("hides the role line if the identity cannot be read", async () => {
    hasToken.mockReturnValue(true);
    auth.getIdentity = vi.fn().mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useNavkitProfileMenuItems(), { wrapper });
    await waitFor(() => expect(auth.getIdentity).toHaveBeenCalled());
    expect(result.current.map((i) => i.title)).toEqual(["Report an issue"]);
  });
});
