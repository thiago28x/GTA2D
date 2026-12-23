import { closeSync, fsyncSync, lstatSync, mkdirSync, openSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { createHash, randomUUID } from "node:crypto";

// Identify the source bytes (including external formatting changes) read
// by the local authoring client, independently from the live room revision.
export function islandMapContentRevision(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

// Validated local authoring callers may stage a complete text file beside
// its target. A failed rename leaves the old file untouched; never unlink
// it to work around a Windows file lock.
export function writeAtomicAuthoringFile(target,json,{label="File",createDirectory=false}={}){
  if(typeof json!=="string"&&!(json instanceof Uint8Array))throw new TypeError(label+" must be serializable text or bytes.");
  const directory=dirname(target);
  if(createDirectory)mkdirSync(directory,{recursive:true});
  const temp = join(directory, `.${basename(target)}.${randomUUID()}.tmp`);
  let mode = 0o666;
  try {
    const current = lstatSync(target);
    if (!current.isFile()) throw new Error(label+" target must be a regular file.");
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

export function writeIslandMapFile(target,map){
  const encoded=JSON.stringify(map,null,2);
  if(typeof encoded!=="string")throw new TypeError("Map must be serializable JSON.");
  const bytes = encoded + "\n";
  writeAtomicAuthoringFile(target,bytes,{label:"Map",createDirectory:true});
  return islandMapContentRevision(bytes);
}
