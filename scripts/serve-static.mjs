// Serves the static export in out/ under the same base path GitHub Pages uses, for Playwright.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const root = resolve("out");
const basePath = process.env.PAGES_BASE_PATH ?? "/matladan";
const port = Number(process.env.PORT ?? 4173);

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

async function resolveFile(urlPath) {
  const relative = normalize(decodeURIComponent(urlPath)).replace(/^[/\\]+/, "");
  const candidate = join(root, relative);
  if (candidate !== root && !candidate.startsWith(root + sep)) return null;

  const info = await stat(candidate).catch(() => null);
  if (info?.isFile()) return candidate;
  if (info?.isDirectory()) return resolveFile(join(relative, "index.html"));
  return null;
}

async function send(res, file, status = 200) {
  res.writeHead(status, { "Content-Type": contentTypes[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? "/", "http://localhost");
  if (!pathname.startsWith(basePath)) {
    res.writeHead(302, { Location: `${basePath}/` }).end();
    return;
  }

  const file = await resolveFile(pathname.slice(basePath.length) || "/");
  if (file) return send(res, file);

  const notFound = await resolveFile("404.html");
  if (notFound) return send(res, notFound, 404);
  res.writeHead(404).end("Not found");
}).listen(port, () => console.log(`Serving ${root} at http://localhost:${port}${basePath}/`));
