import { afterEach, describe, expect, test, vi } from "vitest";
import { plan } from "@/test/fixtures";

const row = { data: plan(), updated_at: "2026-12-08T00:00:00Z" };
const upsert = vi.fn(async () => ({ error: null }));
const maybeSingle = vi.fn(async () => ({ data: row, error: null }));
const auth = {
  getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
  onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
  signInWithOtp: vi.fn(async () => ({ error: null })),
  verifyOtp: vi.fn(async () => ({ error: { message: "Token has expired" } })),
  signOut: vi.fn(async () => ({ error: null })),
};

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }), upsert }),
    auth,
  }),
}));

async function loadModule(configured: boolean) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", configured ? "https://example.supabase.co" : "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", configured ? "anon" : "");
  return import("./cloud");
}

describe("cloud sync", () => {
  afterEach(() => vi.unstubAllEnvs());

  test("is disabled without configuration", async () => {
    const cloud = await loadModule(false);
    expect(cloud.isSyncConfigured()).toBe(false);
    await expect(cloud.pullSnapshot("user")).rejects.toThrow("not configured");
  });

  test("pulls and validates the user's snapshot", async () => {
    const cloud = await loadModule(true);
    await expect(cloud.pullSnapshot("user")).resolves.toEqual({ data: row.data, updatedAt: row.updated_at });
  });

  test("rejects a cloud copy that fails validation", async () => {
    const cloud = await loadModule(true);
    maybeSingle.mockResolvedValueOnce({ data: { data: { incomes: 5 }, updated_at: "" }, error: null } as never);
    await expect(cloud.pullSnapshot("user")).rejects.toThrow("could not be read");
  });

  test("pushes one row per user", async () => {
    const cloud = await loadModule(true);
    await cloud.pushSnapshot("user", plan());
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: "user", data: plan() }), { onConflict: "user_id" });
  });

  test("email sign-in sends a code and surfaces auth errors", async () => {
    vi.stubGlobal("window", { location: { origin: "https://utofinance.test" } });
    const cloud = await loadModule(true);
    await cloud.sendSignInCode("a@b.co");
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "a@b.co",
      options: { shouldCreateUser: true, emailRedirectTo: "https://utofinance.test/settings" },
    });
    await expect(cloud.verifySignInCode("a@b.co", "123456")).rejects.toThrow("Token has expired");
    await expect(cloud.currentSession()).resolves.toBeNull();
    const stop = await cloud.onSessionChange(() => {});
    stop();
    await cloud.signOut();
    expect(auth.signOut).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
