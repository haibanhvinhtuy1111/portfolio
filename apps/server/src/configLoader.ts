import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_GIFT_CONFIG, GiftConfigSchema, type GiftConfig } from '@race/shared';

export interface ConfigLoaderCallbacks {
  onReload: (config: GiftConfig) => void;
  onError?: (err: Error) => void;
}

/**
 * Loads, validates (Zod), atomically saves, and hot-reloads `config/gifts.json`
 * without restarting the race server.
 */
export class GiftConfigLoader {
  private readonly filePath: string;
  private current: GiftConfig = DEFAULT_GIFT_CONFIG;
  private watcher: fs.FSWatcher | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
  }

  loadInitial(): GiftConfig {
    if (!fs.existsSync(this.filePath)) {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(DEFAULT_GIFT_CONFIG, null, 2), 'utf8');
      this.current = DEFAULT_GIFT_CONFIG;
      return this.current;
    }

    const raw = fs.readFileSync(this.filePath, 'utf8');
    const parsed = GiftConfigSchema.parse(JSON.parse(raw));
    this.current = parsed;
    return this.current;
  }

  getConfig(): GiftConfig {
    return this.current;
  }

  /** Validate with Zod and atomically write to disk (triggers hot-reload cleanly). */
  saveConfig(nextConfig: unknown): GiftConfig {
    const validated = GiftConfigSchema.parse(nextConfig);
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpFile = `${this.filePath}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpFile, `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
    fs.renameSync(tmpFile, this.filePath);
    this.current = validated;
    return validated;
  }

  watch(callbacks: ConfigLoaderCallbacks): void {
    this.stopWatching();
    const dir = path.dirname(this.filePath);
    const basename = path.basename(this.filePath);

    fs.mkdirSync(dir, { recursive: true });
    this.watcher = fs.watch(dir, (_eventType, filename) => {
      if (filename && filename !== basename) return;
      if (this.debounceTimer) clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        try {
          if (!fs.existsSync(this.filePath)) return;
          const raw = fs.readFileSync(this.filePath, 'utf8');
          const parsed = GiftConfigSchema.parse(JSON.parse(raw));
          this.current = parsed;
          callbacks.onReload(parsed);
        } catch (err) {
          callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
        }
      }, 150);
    });
  }

  stopWatching(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }
}
