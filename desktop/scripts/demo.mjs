// Loopback only. Serve an explicit in-memory production-mode bundle, never the
// Vite dev server, project files, public directory, environment or Tauri app.
import { createServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath, pathToFileURL } from "node:url";
import { extname } from "node:path";
import { build } from "vite";
import react from "@vitejs/plugin-react";

const fromHere = (path) => fileURLToPath(new URL(path, import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const preferredPort = 1432;

export async function buildDemo() {
  const bundle = await build({
    root: fromHere("../demo/"),
    configFile: false,
    publicDir: false,
    envFile: false,
    envPrefix: [],
    logLevel: "warn",
    plugins: [
      {
        name: "sample-read-model",
        enforce: "pre",
        resolveId(source, importer) {
          // Only the production dashboard's two list calls use sample data.
          if (source === "./api" && importer?.endsWith("/src/lib/useCommandSnapshot.ts")) {
            return fromHere("../demo/sample.ts");
          }
          if (source.startsWith("@tauri-apps/")) {
            this.error("Native dependencies are forbidden in the browser demo");
          }
        },
      },
      react(),
    ],
    build: { write: false, modulePreload: false },
  });
  return new Map(bundle.output.map((file) => [
    "/" + file.fileName, file.type === "chunk" ? file.code : file.source,
  ]));
}

export async function startDemo(port = preferredPort) {
  const assets = await buildDemo();
  const server = createServer((request, response) => {
    const path = request.url === "/" ? "/index.html" : request.url;
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", [
      "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
    ].join("; "));
    if (request.headers.host !== "127.0.0.1:" + server.address().port ||
        !["GET", "HEAD"].includes(request.method) || !assets.has(path)) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader("Content-Type", types[extname(path)] + "; charset=utf-8");
    response.end(assets.get(path));
  });
  const listen = async (candidate) => {
    server.listen(candidate, "127.0.0.1");
    await once(server, "listening");
  };
  try {
    await listen(port);
  } catch (error) {
    if (port === 0 || error.code !== "EADDRINUSE") throw error;
    await listen(0);
  }
  return { server, url: "http://127.0.0.1:" + server.address().port + "/" };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { server, url } = await startDemo();
  if (server.address().port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy. Using an available loopback port.`);
  }
  console.log("\nGrokPtah · Sample data only\nOpen " + url + "\nPress Ctrl+C to stop.\n");
}
