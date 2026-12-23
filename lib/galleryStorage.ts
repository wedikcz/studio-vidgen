'use client';

import type { MediaItem } from './types';
import {
  saveMediaBlobFromUrl,
  saveMediaDataUrl,
  loadMediaAsset,
} from './mediaDb';

const GALLERY_META_STORAGE_KEY = 'aethercut_gallery_items_v1';
const MAX_PERSISTED_GALLERY_ITEMS = 40;

function galleryImageKey(itemId: number): string {
  return `gallery:${itemId}:image`;
}

function galleryVideoKey(itemId: number): string {
  return `gallery:${itemId}:video`;
}

export async function persistGalleryItem(item: MediaItem): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    let hasStoredImage = false;
    let hasStoredVideo = false;

    if (item.imageUrl) {
      if (item.imageUrl.startsWith('data:')) {
        hasStoredImage = await saveMediaDataUrl(galleryImageKey(item.id), item.imageUrl);
      } else if (item.imageUrl.startsWith('blob:')) {
        hasStoredImage = await saveMediaBlobFromUrl(galleryImageKey(item.id), item.imageUrl);
      }
    }

    if (item.videoUrl && item.videoUrl.startsWith('blob:')) {
      hasStoredVideo = await saveMediaBlobFromUrl(galleryVideoKey(item.id), item.videoUrl);
    }

    const existing = readPersistedGalleryMeta();
    const metaItem: MediaItem & { _idbImage?: boolean; _idbVideo?: boolean } = {
      ...item,
      imageUrl: hasStoredImage
        ? undefined
        : item.imageUrl && item.imageUrl.startsWith('https://')
        ? item.imageUrl
        : undefined,
      videoUrl: hasStoredVideo
        ? undefined
        : item.videoUrl && item.videoUrl.startsWith('https://')
        ? item.videoUrl
        : undefined,
      _idbImage: hasStoredImage,
      _idbVideo: hasStoredVideo,
    };

    const next = [metaItem, ...existing.filter((x) => x.id !== item.id)].slice(
      0,
      MAX_PERSISTED_GALLERY_ITEMS
    );
    localStorage.setItem(GALLERY_META_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors gracefully
  }
}

function readPersistedGalleryMeta(): Array<
  MediaItem & { _idbImage?: boolean; _idbVideo?: boolean }
> {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GALLERY_META_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function loadPersistedGalleryItems(): Promise<MediaItem[]> {
  const metas = readPersistedGalleryMeta();
  if (metas.length === 0) return [];

  const hydrated = await Promise.all(
    metas.map(async (entry) => {
      const { _idbImage, _idbVideo, ...rest } = entry;
      let imageUrl = rest.imageUrl;
      let videoUrl = rest.videoUrl;
      if (_idbImage) {
        const loaded = await loadMediaAsset(galleryImageKey(rest.id));
        if (loaded) imageUrl = loaded;
      }
      if (_idbVideo) {
        const loaded = await loadMediaAsset(galleryVideoKey(rest.id));
        if (loaded) videoUrl = loaded;
      }
      return {
        ...rest,
        imageUrl,
        videoUrl,
      } as MediaItem;
    })
  );

  return hydrated;
}
