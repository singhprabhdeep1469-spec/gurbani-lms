import "server-only";
import { AwsClient } from "aws4fetch";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Object storage for audio. Two drivers:
 * - "local": files under STORAGE_DIR (default .storage/). Development, tests, or a single
 *   server with a persistent disk.
 * - "s3": any S3-compatible bucket; planned for Cloudflare R2 (no egress fees).
 * Files are small (≤ 5 MB), so objects are read whole and ranges are sliced in memory.
 */
export interface Storage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
}

const SAFE_KEY = /^[a-z0-9][a-z0-9/_.-]{0,200}$/;
function checkKey(key: string) {
  if (!SAFE_KEY.test(key) || key.includes("..")) throw new Error(`Unsafe storage key: ${key}`);
}

class LocalStorage implements Storage {
  constructor(private root: string) {}
  private file(key: string) {
    checkKey(key);
    return path.join(this.root, key);
  }
  async put(key: string, body: Uint8Array) {
    const f = this.file(key);
    await mkdir(path.dirname(f), { recursive: true });
    await writeFile(f, body);
  }
  async get(key: string) {
    try {
      return new Uint8Array(await readFile(this.file(key)));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
  }
  async delete(key: string) {
    await rm(this.file(key), { force: true });
  }
}

class S3Storage implements Storage {
  private client: AwsClient;
  constructor(private endpoint: string, private bucket: string, accessKeyId: string, secretAccessKey: string, region: string) {
    this.client = new AwsClient({ accessKeyId, secretAccessKey, region, service: "s3" });
  }
  private url(key: string) {
    checkKey(key);
    return `${this.endpoint.replace(/\/+$/, "")}/${this.bucket}/${key}`;
  }
  async put(key: string, body: Uint8Array, contentType: string) {
    const res = await this.client.fetch(this.url(key), { method: "PUT", body: Buffer.from(body), headers: { "Content-Type": contentType } });
    if (!res.ok) throw new Error(`Storage PUT failed: ${res.status}`);
  }
  async get(key: string) {
    const res = await this.client.fetch(this.url(key));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Storage GET failed: ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  async delete(key: string) {
    const res = await this.client.fetch(this.url(key), { method: "DELETE" });
    if (!res.ok && res.status !== 404) throw new Error(`Storage DELETE failed: ${res.status}`);
  }
}

let instance: Storage | undefined;

export function storage(): Storage {
  if (instance) return instance;
  const driver = process.env.STORAGE_DRIVER ?? (process.env.S3_BUCKET ? "s3" : "local");
  if (driver === "s3") {
    const need = (k: string) => {
      const v = process.env[k];
      if (!v) throw new Error(`${k} is required for STORAGE_DRIVER=s3`);
      return v;
    };
    instance = new S3Storage(need("S3_ENDPOINT"), need("S3_BUCKET"), need("S3_ACCESS_KEY_ID"), need("S3_SECRET_ACCESS_KEY"), process.env.S3_REGION ?? "auto");
  } else if (driver === "local") {
    // Runtime path: tell the bundler not to trace it (otherwise it traces the whole project).
    instance = new LocalStorage(path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.STORAGE_DIR ?? ".storage"));
  } else {
    throw new Error(`Unknown STORAGE_DRIVER: ${driver}`);
  }
  return instance;
}
