import { useSyncExternalStore } from "react";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// The browser fires this once, soon after load, so main.tsx imports this file to catch it.
let event: InstallEvent | null = null;
const listeners = new Set<() => void>();
const set = (next: InstallEvent | null) => {
  event = next;
  listeners.forEach((listener) => listener());
};
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  set(e as InstallEvent);
});
window.addEventListener("appinstalled", () => set(null));

const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function useInstall() {
  const ready = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => event);
  return {
    way: isInstalled() ? null : ready ? "button" as const : isIos() ? "ios" as const : null,
    install: async () => {
      await ready?.prompt();
      await ready?.userChoice;
      set(null);
    },
  };
}
