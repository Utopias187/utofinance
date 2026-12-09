import { beforeEach, describe, expect, it, vi } from "vitest";

type InstallModule = typeof import("./install-prompt");

/** A stand-in for `window` that can fire the browser's install events. */
function fakeWindow(standalone = false) {
  const target = new EventTarget() as EventTarget & { matchMedia: (query: string) => { matches: boolean } };
  target.matchMedia = (query) => ({ matches: standalone && query === "(display-mode: standalone)" });
  return target;
}

function promptEvent(outcome: "accepted" | "dismissed") {
  const event = new Event("beforeinstallprompt", { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
  event.prompt = vi.fn(async () => {});
  event.userChoice = Promise.resolve({ outcome });
  return event;
}

let install: InstallModule;

beforeEach(async () => {
  vi.resetModules();
  install = await import("./install-prompt");
});

describe("install prompt tracking", () => {
  it("starts unavailable and has nothing to prompt", async () => {
    expect(install.getInstallState()).toBe("unavailable");
    expect(await install.promptInstall()).toBe(false);
  });

  it("reports an installed app when running in its own window", () => {
    install.startInstallTracking(fakeWindow(true) as unknown as Window);
    expect(install.getInstallState()).toBe("installed");
  });

  it("holds the browser's prompt, suppresses its banner and notifies subscribers", () => {
    const win = fakeWindow();
    install.startInstallTracking(win as unknown as Window);
    const listener = vi.fn();
    const unsubscribe = install.subscribeInstallState(listener);
    const event = promptEvent("accepted");
    win.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(install.getInstallState()).toBe("available");
    expect(listener).toHaveBeenCalledOnce();
    unsubscribe();
    win.dispatchEvent(new Event("appinstalled"));
    expect(listener).toHaveBeenCalledOnce();
    expect(install.getInstallState()).toBe("installed");
  });

  it("marks the app installed when the person accepts, and uses each prompt only once", async () => {
    const win = fakeWindow();
    install.startInstallTracking(win as unknown as Window);
    const event = promptEvent("accepted");
    win.dispatchEvent(event);
    expect(await install.promptInstall()).toBe(true);
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(install.getInstallState()).toBe("installed");
    expect(await install.promptInstall()).toBe(false);
  });

  it("goes back to unavailable when the person dismisses the dialog", async () => {
    const win = fakeWindow();
    install.startInstallTracking(win as unknown as Window);
    win.dispatchEvent(promptEvent("dismissed"));
    expect(await install.promptInstall()).toBe(false);
    expect(install.getInstallState()).toBe("unavailable");
  });

  it("attaches its listeners only once", () => {
    const win = fakeWindow();
    const add = vi.spyOn(win, "addEventListener");
    install.startInstallTracking(win as unknown as Window);
    install.startInstallTracking(win as unknown as Window);
    expect(add).toHaveBeenCalledTimes(2);
  });
});
