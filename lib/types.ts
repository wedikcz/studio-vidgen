export type MediaType = 'image' | 'video' | 'flick';

export type SortOption = 'likes' | 'recent' | 'popular';

export interface MediaItem {
  id: number;
  prompt: string;
  negativePrompt?: string;
  tags: string[];
  likes: string;
  numericLikes: number;
  hue: number;
  mediaType: MediaType;
  checkpoint: string;
  aspectRatio: string;
  createdAt: string;
  featured?: boolean;
  resolution?: string;
  seed?: number;
  duration?: string;
  style?: string;
  cameraMotion?: string;
  videoUrl?: string;
  imageUrl?: string;
  operationName?: string;
  fps?: number;
  userId?: string;
  timestamp?: string;
  moderationStatus?: 'approved' | 'pending_review' | 'flagged' | 'rejected';
}

export interface Language {
  code: string;
  name: string;
  nativeName: string;
  flagEmoji: string;
}

export interface VideoGenerationParams {
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  duration: '5s' | '10s' | '15s';
  style: string;
  cameraMotion: string;
  resolution: '720p' | '1080p';
  numberOfVideos?: number;
}

export interface GenerationSettings {
  mode: MediaType;
  prompt: string;
  negativePrompt: string;
  checkpoint: string;
  aspectRatio: string;
  quality: string;
  loraScale: number;
  guidanceScale: number;
  steps: number;
  seed?: number;
  videoDuration?: '5s' | '10s' | '15s';
  videoStyle?: string;
  cameraMotion?: string;
}
