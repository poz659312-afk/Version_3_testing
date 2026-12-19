export const IDE_NAV_COLLAPSED_KEY = "chameleon_ide_nav_collapsed";
export const IDE_NAV_COLLAPSED_EVENT = "chameleon:ide-nav-collapsed";

export function readIdeNavCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(IDE_NAV_COLLAPSED_KEY) === "true";
  } catch (error) {
    console.warn("Failed to read IDE navigation state:", error);
    return false;
  }
}

export function writeIdeNavCollapsed(collapsed: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(IDE_NAV_COLLAPSED_KEY, String(collapsed));
  } catch (error) {
    console.warn("Failed to save IDE navigation state:", error);
  }
  window.dispatchEvent(
    new CustomEvent<boolean>(IDE_NAV_COLLAPSED_EVENT, { detail: collapsed })
  );
}
