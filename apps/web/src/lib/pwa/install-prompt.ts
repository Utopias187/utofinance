/** Chromium's install prompt event, which TypeScript's DOM types do not include. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** `available` means the browser offered an install prompt this app can show. */
export type InstallState = "unavailable" | "available" | "installed";

let state: InstallState = "unavailable";
let deferred: BeforeInstallPromptEvent | null = null;
let tracking = false;
const listeners = new Set<() => void>();

function setState(next: InstallState) {
  state = next;
  for (const listener of listeners) listener();
}

/**
 * Starts listening for the browser's install events. Called once at startup,
 * because the prompt event fires shortly after load and is not repeated for
 * components that mount later.
 */
export function startInstallTracking(target: Window = window): void {
  if (tracking) return;
  tracking = true;
  if (target.matchMedia?.("(display-mode: standalone)").matches) setState("installed");
  target.addEventListener("beforeinstallprompt", (event) => {
    // Keep the browser's own banner from appearing; the app shows an Install button instead.
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    setState("available");
  });
  target.addEventListener("appinstalled", () => {
    deferred = null;
    setState("installed");
  });
}

export function subscribeInstallState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getInstallState(): InstallState {
  return state;
}

/** Shows the browser's install dialog. Resolves true when the person accepts. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  // A prompt event can only be used once.
  deferred = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  setState(outcome === "accepted" ? "installed" : "unavailable");
  return outcome === "accepted";
}
