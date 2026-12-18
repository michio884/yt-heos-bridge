import fs from 'fs';
import path from 'path';
import { DataStore } from 'yt-cast-receiver';

export class FileCastDataStore extends DataStore {
  private readonly filePath: string;
  private cache: Record<string, unknown> = {};

  constructor(dataDir: string) {
    super();
    this.filePath = path.join(dataDir, 'cast-store.json');
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        this.cache = JSON.parse(raw) as Record<string, unknown>;
      }
    } catch {
      this.cache = {};
    }
  }

  private persist(): void {
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.cache, null, 2), 'utf-8');
    fs.renameSync(tmp, this.filePath);
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.cache[key] = value;
    this.persist();
  }

  async get<T>(key: string): Promise<T | null> {
    if (Object.prototype.hasOwnProperty.call(this.cache, key)) {
      return this.cache[key] as T;
    }
    return null;
  }
}
