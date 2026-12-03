// Next 16.5's static export writes a nested page's prefetch segment as folders
// (out/matlador/handla/__next.matlador/handla/__PAGE__.txt), while the client router asks for one dotted file name
// (out/matlador/handla/__next.matlador.handla.__PAGE__.txt). A static host answers 404, and in WebKit a click that
// lands while that prefetch fails can leave the router waiting for a page it never fetches. This writes each
// segment file under the dotted name as well. The root page's segment is already dotted, so it is left as it is.
import { copyFile, readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const out = process.argv[2] ?? "out";

async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else yield path;
  }
}

/** The folder named `__next.…` that the file is under, and the directory that holds it. */
function segmentRoot(file) {
  const parts = file.split(sep);
  const index = parts.findIndex((part) => part.startsWith("__next."));
  if (index === -1 || index === parts.length - 1) return null;
  return { holder: parts.slice(0, index).join(sep), folder: parts.slice(0, index + 1).join(sep) };
}

let written = 0;
for await (const file of files(out)) {
  const root = segmentRoot(file);
  if (!root) continue;
  const dotted = relative(root.holder, file).split(sep).join(".");
  await copyFile(file, join(root.holder, dotted));
  written++;
}
console.log(`flatten-segments: wrote ${written} dotted segment files in ${out}/`);
