import { logger } from './logger.js';

export interface CacheEntry<T> {
  data: T;
  timestamp: Date;
  ttl: number;
}

export interface CacheOptions {
  defaultTtl?: number;
  maxSize?: number;
  cleanupInterval?: number;
}

export class MemoryCache<T = unknown> {
  private cache = new Map<string, CacheEntry<T>>();
  private defaultTtl: number;
  private maxSize: number;
  private cleanupTimer?: NodeJS.Timeout;

  constructor(options: CacheOptions = {}) {
    this.defaultTtl = options.defaultTtl ?? 600000; // 10 minutes
    this.maxSize = options.maxSize ?? 1000;
    
    const cleanupInterval = options.cleanupInterval ?? 60000; // 1 minute
    this.cleanupTimer = setInterval(() => this.cleanup(), cleanupInterval);
  }

  get(key: string): T | undefined {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return undefined;
    }

    if (this.isExpired(entry)) {
      this.cache.delete(key);
      logger.debug('Cache entry expired', { key });
      return undefined;
    }

    logger.debug('Cache hit', { key });
    return entry.data;
  }

  set(key: string, data: T, ttl?: number): void {
    if (this.cache.size >= this.maxSize) {
      this.evictOldest();
    }

    const entry: CacheEntry<T> = {
      data,
      timestamp: new Date(),
      ttl: ttl ?? this.defaultTtl
    };

    this.cache.set(key, entry);
    logger.debug('Cache set', { key, ttl: entry.ttl });
  }

  has(key: string): boolean {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return false;
    }

    if (this.isExpired(entry)) {
      this.cache.delete(key);
      return false;
    }

    return true;
  }

  delete(key: string): boolean {
    const deleted = this.cache.delete(key);
    if (deleted) {
      logger.debug('Cache entry deleted', { key });
    }
    return deleted;
  }

  clear(): void {
    const size = this.cache.size;
    this.cache.clear();
    logger.info('Cache cleared', { entriesRemoved: size });
  }

  size(): number {
    return this.cache.size;
  }

  keys(): string[] {
    return Array.from(this.cache.keys());
  }

  getStats(): {
    size: number;
    entries: Array<{ key: string; age: number; ttl: number }>;
  } {
    const now = Date.now();
    const entries = Array.from(this.cache.entries()).map(([key, entry]) => ({
      key,
      age: now - entry.timestamp.getTime(),
      ttl: entry.ttl
    }));

    return { size: this.cache.size, entries };
  }

  private isExpired(entry: CacheEntry<T>): boolean {
    const now = Date.now();
    const expiry = entry.timestamp.getTime() + entry.ttl;
    return now > expiry;
  }

  private cleanup(): void {
    const before = this.cache.size;
    let removed = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (this.isExpired(entry)) {
        this.cache.delete(key);
        removed++;
      }
    }

    if (removed > 0) {
      logger.debug('Cache cleanup completed', { 
        before, 
        after: this.cache.size, 
        removed 
      });
    }
  }

  private evictOldest(): void {
    if (this.cache.size === 0) {
      return;
    }

    let oldestKey: string | undefined;
    let oldestTime = Date.now();

    for (const [key, entry] of this.cache.entries()) {
      if (entry.timestamp.getTime() < oldestTime) {
        oldestTime = entry.timestamp.getTime();
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
      logger.debug('Evicted oldest cache entry', { key: oldestKey });
    }
  }

  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
    this.clear();
  }
}

// Cache instances for different data types
export const codeContextCache = new MemoryCache({
  defaultTtl: 300000, // 5 minutes
  maxSize: 500
});

export const gitHistoryCache = new MemoryCache({
  defaultTtl: 600000, // 10 minutes
  maxSize: 200
});

export const dependencyCache = new MemoryCache({
  defaultTtl: 1800000, // 30 minutes
  maxSize: 100
});

export const aiInsightsCache = new MemoryCache({
  defaultTtl: 3600000, // 1 hour
  maxSize: 100
});

export function createCacheKey(...parts: (string | number | boolean)[]): string {
  return parts.map(part => String(part)).join(':');
}

export function invalidateRelatedCache(filePath: string): void {
  const patterns = [
    filePath,
    `context:${filePath}`,
    `git:${filePath}`,
    `deps:${filePath}`,
    `ai:${filePath}`
  ];

  [codeContextCache, gitHistoryCache, dependencyCache, aiInsightsCache].forEach(cache => {
    cache.keys().forEach(key => {
      if (patterns.some(pattern => key.includes(pattern))) {
        cache.delete(key);
      }
    });
  });

  logger.debug('Invalidated related cache entries', { filePath, patterns });
}