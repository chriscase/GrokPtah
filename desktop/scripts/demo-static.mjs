// Reuse the isolated demo bundle without starting a server or reading dist.
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDemo } from "./demo.mjs";

export async function writeStandalone() {
  const assets = await buildDemo();
  const take = (name) => {
    if (!assets.has(name)) throw new Error("Missing demo asset " + name);
    const text = String(assets.get(name));
    assets.delete(name);
    return text;
  };
  // The SVG appears both in the page's favicon and in the dashboard header.
  for (const path of assets.keys()) {
    if (!path.endsWith(".svg")) continue;
    const uri = "data:image/svg+xml;base64," + Buffer.from(take(path)).toString("base64");
    for (const [key, content] of assets) assets.set(key, String(content).replaceAll(path, uri));
  }
  const hashes = [];
  const page = take("/index.html")
    .replace(/<script [^>]*src="([^"]+)"[^>]*><\/script>/g, (_, path) => {
      const js = take(path).replace(/<\//g, "<\\/").replace(/<!--/g, "\\x3c!--");
      hashes.push("'sha256-" + createHash("sha256").update(js).digest("base64") + "'");
      return '<script type="module">' + js + "</script>";
    })
    .replace(/<link rel="stylesheet" [^>]*href="([^"]+)"[^>]*>/g,
      (_, path) => "<style>" + take(path).replace(/<\//g, "<\\/") + "</style>");
  if (!hashes.length || assets.size) throw new Error("Unexpected standalone demo bundle layout");
  const policy = "default-src 'none'; base-uri 'none'; form-action 'none'; img-src data:; " +
    "style-src 'unsafe-inline'; script-src " + hashes.join(" ");
  const html = page.replace("<head>", '<head>\n    <meta http-equiv="Content-Security-Policy" content="' + policy + '">');
  const destination = new URL("../.demo/GrokPtah.html", import.meta.url);
  await mkdir(new URL(".", destination), { recursive: true });
  await writeFile(destination, html);
  return destination;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("Open " + fileURLToPath(await writeStandalone()) + " in your browser.");
}
