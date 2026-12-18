const key = "grokptah.commandHome.launch";

export function commandLaunchEnabled(): boolean {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

export function saveCommandLaunch(enabled: boolean): boolean {
  try {
    if (enabled) localStorage.setItem(key, "true");
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
