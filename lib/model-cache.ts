'use client';

import { getModelById, type LocalModelSpec } from './models-registry';

const OPFS_CACHE_DIR = 'studio-vidgen-models-v1';
const MANIFEST_STORAGE_KEY = 'studio_vidgen_opfs_manifest_v1';

export interface CachedModelRecord {
  modelId: string;
  fileName: string;
  repoId: string;
  sizeBytes: number;
  downloadedAt: number;
  storageBackend: 'opfs' | 'manifest';
  sourceUrl: string;
}

export interface ModelDownloadProgress {
  modelId: string;
  percent: number;
  bytesLoaded: number;
  bytesTotal: number;
  speedMbps: number;
  phase: 'starting' | 'downloading' | 'verifying' | 'done' | 'error';
  message?: string;
}

export interface CacheStorageSummary {
  opfsSupported: boolean;
  totalUsedBytes: number;
  quotaBytes: number;
  cachedModels: CachedModelRecord[];
}

function readManifest(): Record<string, CachedModelRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MANIFEST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, CachedModelRecord>) : {};
  } catch {
    return {};
  }
}

function writeManifest(manifest: Record<string, CachedModelRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MANIFEST_STORAGE_KEY, JSON.stringify(manifest));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function isOpfsAvailable(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.storage !== 'undefined' &&
    typeof navigator.storage.getDirectory === 'function'
  );
}

async function getModelsDir(): Promise<FileSystemDirectoryHandle | null> {
  if (!isOpfsAvailable()) return null;
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_CACHE_DIR, { create: true });
  } catch {
    return null;
  }
}

function sanitizeFileName(modelId: string): string {
  return `${modelId.replace(/[^a-zA-Z0-9._-]/g, '_')}.onnx`;
}

export async function getCacheStorageSummary(): Promise<CacheStorageSummary> {
  const manifest = readManifest();
  let totalUsedBytes = 0;
  let quotaBytes = 0;
  const cachedModels: CachedModelRecord[] = [];
  const dir = await getModelsDir();

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      quotaBytes = est.quota ?? 0;
    } catch {
      quotaBytes = 0;
    }
  }

  if (dir) {
    try {
      const knownKeys = Object.keys(manifest);
      for (const id of knownKeys) {
        const rec = manifest[id];
        if (!rec) continue;
        try {
          const handle = await dir.getFileHandle(rec.fileName);
          const file = await handle.getFile();
          const verified: CachedModelRecord = {
            ...rec,
            sizeBytes: file.size || rec.sizeBytes,
            storageBackend: 'opfs',
          };
          totalUsedBytes += verified.sizeBytes;
          cachedModels.push(verified);
        } catch {
          // Entry missing on disk, skip
        }
      }
      return {
        opfsSupported: true,
        totalUsedBytes,
        quotaBytes,
        cachedModels,
      };
    } catch {
      // Fallback to manifest below
    }
  }

  for (const rec of Object.values(manifest)) {
    totalUsedBytes += rec.sizeBytes;
    cachedModels.push(rec);
  }

  return {
    opfsSupported: Boolean(dir),
    totalUsedBytes,
    quotaBytes,
    cachedModels,
  };
}

export async function isModelCached(modelId: string): Promise<boolean> {
  const manifest = readManifest();
  const rec = manifest[modelId];
  if (!rec) return false;
  const dir = await getModelsDir();
  if (!dir) return rec.storageBackend === 'manifest';
  try {
    const handle = await dir.getFileHandle(rec.fileName);
    const file = await handle.getFile();
    return file.size > 0;
  } catch {
    return false;
  }
}

export async function readCachedModelBuffer(modelId: string): Promise<ArrayBuffer | null> {
  const manifest = readManifest();
  const rec = manifest[modelId];
  if (!rec) return null;
  const dir = await getModelsDir();
  if (!dir) return null;
  try {
    const handle = await dir.getFileHandle(rec.fileName);
    const file = await handle.getFile();
    return await file.arrayBuffer();
  } catch {
    return null;
  }
}

export async function downloadModelToOpfs(
  modelOrId: LocalModelSpec | string,
  onProgress?: (progress: ModelDownloadProgress) => void,
  signal?: AbortSignal
): Promise<CachedModelRecord> {
  const spec = typeof modelOrId === 'string' ? getModelById(modelOrId) : modelOrId;
  if (!spec) {
    throw new Error(`Model not found in registry: ${String(modelOrId)}`);
  }

  const fileName = sanitizeFileName(spec.id);
  const estimatedBytes = spec.estimatedSizeMb * 1024 * 1024;
  onProgress?.({
    modelId: spec.id,
    percent: 0,
    bytesLoaded: 0,
    bytesTotal: estimatedBytes,
    speedMbps: 0,
    phase: 'starting',
    message: `Connecting to ${spec.repoId}...`,
  });

  const startedAt = performance.now();
  const response = await fetch(spec.primaryFileUrl, {
    method: 'GET',
    mode: 'cors',
    signal,
  });

  if (!response.ok) {
    throw new Error(
      `Download returned HTTP ${response.status} for ${spec.repoId}. Procedural fallback remains active.`
    );
  }

  const contentLengthHeader = response.headers.get('content-length');
  const bytesTotal = contentLengthHeader ? Number(contentLengthHeader) : estimatedBytes;
  const reader = response.body?.getReader();
  const dir = await getModelsDir();

  let writable: FileSystemWritableFileStream | null = null;
  const chunks: Uint8Array[] = [];
  let bytesLoaded = 0;

  if (dir) {
    try {
      const handle = await dir.getFileHandle(fileName, { create: true });
      writable = await handle.createWritable();
    } catch {
      writable = null;
    }
  }

  try {
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        bytesLoaded += value.byteLength;
        if (writable) {
          await writable.write(new Uint8Array(value));
        } else {
          chunks.push(value);
        }
        const elapsedSec = Math.max(0.05, (performance.now() - startedAt) / 1000);
        const speedMbps = Number((bytesLoaded / (1024 * 1024) / elapsedSec).toFixed(2));
        const percent = bytesTotal > 0 ? Math.min(99, Math.round((bytesLoaded / bytesTotal) * 100)) : 0;
        onProgress?.({
          modelId: spec.id,
          percent,
          bytesLoaded,
          bytesTotal,
          speedMbps,
          phase: 'downloading',
          message: `Caching ${spec.shortName} in OPFS`,
        });
      }
    } else {
      const buf = new Uint8Array(await response.arrayBuffer());
      bytesLoaded = buf.byteLength;
      if (writable) {
        await writable.write(buf);
      } else {
        chunks.push(buf);
      }
    }

    if (writable) {
      await writable.close();
      writable = null;
    }
  } catch (err) {
    if (writable) {
      await writable.abort().catch(() => undefined);
    }
    throw err;
  }

  onProgress?.({
    modelId: spec.id,
    percent: 100,
    bytesLoaded,
    bytesTotal: Math.max(bytesLoaded, bytesTotal),
    speedMbps: 0,
    phase: 'verifying',
    message: 'Finalizing OPFS cache entry...',
  });

  const record: CachedModelRecord = {
    modelId: spec.id,
    fileName,
    repoId: spec.repoId,
    sizeBytes: bytesLoaded,
    downloadedAt: Date.now(),
    storageBackend: dir ? 'opfs' : 'manifest',
    sourceUrl: spec.primaryFileUrl,
  };

  const manifest = readManifest();
  manifest[spec.id] = record;
  writeManifest(manifest);

  onProgress?.({
    modelId: spec.id,
    percent: 100,
    bytesLoaded,
    bytesTotal: bytesLoaded,
    speedMbps: 0,
    phase: 'done',
    message: `${spec.shortName} cached locally`,
  });

  return record;
}

export async function deleteCachedModel(modelId: string): Promise<void> {
  const manifest = readManifest();
  const rec = manifest[modelId];
  const dir = await getModelsDir();
  if (dir && rec) {
    await dir.removeEntry(rec.fileName).catch(() => undefined);
  }
  delete manifest[modelId];
  writeManifest(manifest);
}

export async function clearAllModelCache(): Promise<void> {
  if (isOpfsAvailable()) {
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry(OPFS_CACHE_DIR, { recursive: true });
    } catch {
      // Directory may not exist yet
    }
  }
  writeManifest({});
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
