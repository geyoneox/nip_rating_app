import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// No test may reach the real Taruvi tenant: every provider is a mock. Tests that need a
// specific answer set it with vi.mocked(...).mockResolvedValue(...).
vi.mock("../providers/refineProviders", () => ({
  taruviDataProvider: {},
  taruviAuthProvider: {},
  taruviUserProvider: {},
  taruviAccessControlProvider: {},
  taruviStorageProvider: { create: vi.fn(), getOne: vi.fn() },
  taruviAppProvider: { custom: vi.fn() },
}));

// jsdom has no ResizeObserver (WideTable uses one for its top scrollbar).
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver ??= ResizeObserverStub;

afterEach(() => {
  cleanup();
  vi.resetAllMocks(); // clears calls and any mocked answers, so tests cannot leak into each other
});
