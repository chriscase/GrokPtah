/** Shorten a filesystem path for chrome (prefer last two segments). */
export function shortPath(path: string | null | undefined, max = 42): string {
  if (!path) return "Set working directory…";
  let p = path;
  // Collapse home when it matches a typical macOS/Linux home prefix.
  const homeMatch = p.match(/^(\/Users\/[^/]+|\/home\/[^/]+)/);
  if (homeMatch) {
    p = `~${p.slice(homeMatch[1].length)}`;
  }
  if (p.length <= max) return p;
  const parts = p.split(/[/\\]/).filter(Boolean);
  if (parts.length <= 2) return p;
  return `…/${parts.slice(-2).join("/")}`;
}
