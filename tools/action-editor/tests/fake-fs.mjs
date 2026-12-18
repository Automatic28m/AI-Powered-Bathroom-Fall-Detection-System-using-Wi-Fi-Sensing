// The part of the browser File System Access API the editor uses, backed by node:fs.
import fs from "node:fs";
import path from "node:path";

function fileHandle(file, opts) {
  return {
    kind: "file",
    name: path.basename(file),
    async getFile() {
      const bytes = fs.readFileSync(file);
      return { arrayBuffer: async () => new Uint8Array(bytes).buffer };
    },
    async createWritable() {
      if (opts.failWrite === path.basename(file)) throw new Error("write refused");
      const chunks = [];
      return {
        write: async (chunk) => {
          // A string, or a file object as returned by getFile().
          chunks.push(Buffer.from(typeof chunk === "string" ? chunk : await chunk.arrayBuffer()));
        },
        close: async () => fs.writeFileSync(file, Buffer.concat(chunks)),
      };
    },
  };
}

export function dirHandle(dir, opts = {}) {
  const child = (name, create, make, wrap) => {
    const full = path.join(dir, name);
    if (!fs.existsSync(full)) {
      if (!create) throw Object.assign(new Error("not found"), { name: "NotFoundError" });
      make(full);
    }
    return wrap(full, opts);
  };
  return {
    kind: "directory",
    name: path.basename(dir),
    path: dir,
    async getDirectoryHandle(name, { create } = {}) {
      return child(name, create, (full) => fs.mkdirSync(full), dirHandle);
    },
    async getFileHandle(name, { create } = {}) {
      return child(name, create, (full) => fs.writeFileSync(full, ""), fileHandle);
    },
    async resolve(other) {
      const rel = path.relative(dir, other.path);
      if (rel.startsWith("..")) return null;
      return rel ? rel.split(path.sep) : [];
    },
    async *values() {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        yield e.isDirectory() ? dirHandle(full, opts) : fileHandle(full, opts);
      }
    },
  };
}
