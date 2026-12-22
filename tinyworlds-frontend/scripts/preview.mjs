// Serves the static export (out/) the way production does:
//   npm run build && npm run preview                             the maps, at /tinynyc/, /tinyrao/, …
//   NEXT_PUBLIC_TARGET=home npm run build && npm run preview     the front page, at /
// As deploy.sh lays them out on the server, the maps' scripts answer at /maps/_next/ and a world's
// share card in its own folder; its data is read from public/data/<world>/, wherever the build
// asks for it (/data/<world>/ or /<world>/data/).
// (With NEXT_PUBLIC_BASE_PATH in the build, set it here too: the build inlines it, this reads it.)
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../out", import.meta.url)));
const data = resolve(fileURLToPath(new URL("../public/data", import.meta.url)));
const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");
const port = Number(process.env.PORT ?? 4173);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

if (!existsSync(root)) {
  console.error("No out/ directory. Run `npm run build` first.");
  process.exit(1);
}

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  let path = decodeURIComponent(url.pathname);
  if (base) {
    if (path === base) {
      res.writeHead(308, { location: `${base}/` }).end();
      return;
    }
    if (!path.startsWith(`${base}/`)) {
      res
        .writeHead(404, { "content-type": "text/plain" })
        .end(`Not found. The site is at ${base}/`);
      return;
    }
    path = path.slice(base.length);
  }
  path = normalize(path)
    .replace(/^\/maps\/_next\//, "/_next/")
    .replace(/^\/[a-z0-9]+\/og\//, "/og/")
    .replace(/^\/([a-z0-9]+)\/data\//, "/data/$1/");
  const inData = path.startsWith("/data/");
  let file = inData ? join(data, path.slice("/data/".length)) : join(root, path);
  if (!file.startsWith(inData ? data : root)) {
    res.writeHead(403).end();
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) {
    res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    return;
  }
  res.writeHead(200, {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    "cache-control": "no-cache",
  });
  createReadStream(file).pipe(res);
}).listen(port, () => {
  console.log(`tinyworlds preview: http://localhost:${port}${base}/`);
});
