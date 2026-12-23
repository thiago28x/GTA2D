import { closeSync, fsyncSync, lstatSync, mkdirSync, openSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

// Only callers who have validated the canonical region and normalized the
// map may choose the target. Stage a complete file beside it, never truncate
// the current authored map. A failed rename leaves the old map untouched;
// in particular don't unlink it to work around a Windows file lock.
export function writeIslandMapFile(target, map) {
  const encoded = JSON.stringify(map, null, 2);
  if (typeof encoded !== "string") throw new TypeError("Map must be serializable JSON.");
  const json = encoded + "\n";
  const directory = dirname(target);
  mkdirSync(directory, { recursive: true });
  const temp = join(directory, `.${basename(target)}.${randomUUID()}.tmp`);
  let mode = 0o666;
  try {
    const current = lstatSync(target);
    if (!current.isFile()) throw new Error("Map target must be a regular file.");
    mode = current.mode & 0o777;
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  let fd;
  let staged = false;
  try {
    fd = openSync(temp, "wx", mode);
    staged = true;
    writeFileSync(fd, json, "utf8");
    fsyncSync(fd);
    closeSync(fd);
    fd = undefined;
    renameSync(temp, target);
    staged = false;
  } finally {
    if (fd !== undefined) { try { closeSync(fd); } catch {} }
    if (staged) { try { unlinkSync(temp); } catch {} }
  }
  // On POSIX persist the rename itself where supported. Some platforms
  // (notably Windows) disallow opening directories; the completed rename
  // still succeeded and must not be reported as a failed save.
  let dirFd;
  try { dirFd = openSync(directory, "r"); fsyncSync(dirFd); } catch {}
  finally { if (dirFd !== undefined) { try { closeSync(dirFd); } catch {} } }
}
