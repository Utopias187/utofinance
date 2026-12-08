import type { Session, SupabaseClient } from "@supabase/supabase-js";
import type { FinanceData } from "@/lib/finance/types";
import { financeDataSchema, firstIssue } from "@/lib/store/schema";

const URL_ENV = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY_ENV = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const TABLE = "finance_snapshots";

export function isSyncConfigured(): boolean {
  return Boolean(URL_ENV && KEY_ENV);
}

let client: Promise<SupabaseClient> | null = null;

/** The SDK is only downloaded once someone opens sync, keeping it out of every other page. */
function getClient(): Promise<SupabaseClient> {
  if (!URL_ENV || !KEY_ENV) return Promise.reject(new Error("Cloud sync is not configured for this deployment."));
  client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(URL_ENV, KEY_ENV, { auth: { persistSession: true, autoRefreshToken: true, flowType: "pkce" } }),
  );
  return client;
}

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export async function currentSession(): Promise<Session | null> {
  const { data, error } = await (await getClient()).auth.getSession();
  fail(error);
  return data.session;
}

export async function onSessionChange(listener: (session: Session | null) => void): Promise<() => void> {
  const { data } = (await getClient()).auth.onAuthStateChange((_event, session) => listener(session));
  return () => data.subscription.unsubscribe();
}

export async function sendSignInCode(email: string): Promise<void> {
  const { error } = await (await getClient()).auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: `${window.location.origin}/settings` },
  });
  fail(error);
}

export async function verifySignInCode(email: string, token: string): Promise<void> {
  const { error } = await (await getClient()).auth.verifyOtp({ email, token, type: "email" });
  fail(error);
}

export async function signOut(): Promise<void> {
  const { error } = await (await getClient()).auth.signOut();
  fail(error);
}

export interface CloudSnapshot {
  data: FinanceData;
  updatedAt: string;
}

/** Row-level security limits every query to the signed-in user's own row. */
export async function pullSnapshot(userId: string): Promise<CloudSnapshot | null> {
  const { data, error } = await (await getClient())
    .from(TABLE)
    .select("data, updated_at")
    .eq("user_id", userId)
    .maybeSingle<{ data: unknown; updated_at: string }>();
  fail(error);
  if (!data) return null;
  const parsed = financeDataSchema.safeParse(data.data);
  if (!parsed.success) throw new Error(`The cloud copy could not be read: ${firstIssue(parsed.error)}`);
  return { data: parsed.data, updatedAt: data.updated_at };
}

export async function pushSnapshot(userId: string, snapshot: FinanceData): Promise<string> {
  const updatedAt = new Date().toISOString();
  const { error } = await (await getClient())
    .from(TABLE)
    .upsert({ user_id: userId, data: snapshot, updated_at: updatedAt }, { onConflict: "user_id" });
  fail(error);
  return updatedAt;
}
