import type { MediaType } from './types';

export interface StudioPromptTemplate {
  id: string;
  titleCs: string;
  titleEn: string;
  category: 'video' | 'image' | 'flick' | 'portrait' | 'architecture';
  mode: MediaType;
  aspectRatio: string;
  recommendedModelId: string;
  prompt: string;
  negativePrompt: string;
  styleCue: string;
  cameraCue: string;
}

export interface AgentWorkflowBlueprint {
  id: string;
  titleCs: string;
  titleEn: string;
  summaryCs: string;
  summaryEn: string;
  mode: MediaType;
  stepsCs: string[];
  stepsEn: string[];
  recommendedModelId: string;
  aspectRatio: string;
  duration: '5s' | '10s' | '15s';
  starterPrompt: string;
  negativePrompt: string;
}

export const STUDIO_PROMPT_TEMPLATES: StudioPromptTemplate[] = [
  {
    id: 'tpl-noir-rain',
    titleCs: 'Filmové nádvoří v dešti',
    titleEn: 'Rain-Slicked Courtyard',
    category: 'video',
    mode: 'video',
    aspectRatio: '16:9',
    recommendedModelId: 'wan-2.2',
    prompt:
      'Rain-slicked stone architectural courtyard at blue hour, warm amber window reflections rippling on wet cobblestones, slow dolly push-in, 35mm anamorphic cinema grain, volumetric mist',
    negativePrompt: 'blurry, flickering, watermark, jittery camera, low resolution',
    styleCue: 'Cinematic Cinema',
    cameraCue: 'Dynamic Push-In',
  },
  {
    id: 'tpl-alpine-aerial',
    titleCs: 'Alpský hřeben za úsvitu',
    titleEn: 'Alpine Ridge at Dawn',
    category: 'video',
    mode: 'video',
    aspectRatio: '16:9',
    recommendedModelId: 'ltx-2.5',
    prompt:
      'Golden sunrise breaking across misty alpine peaks, soft cloud sea rolling between pine valleys, ultra-smooth aerial drone glide forward, crisp natural dynamic range, 60fps cinema feel',
    negativePrompt: 'artifact, oversaturated, distorted horizon, shaky motion, text',
    styleCue: 'Cinematic Cinema',
    cameraCue: 'Smooth Pan',
  },
  {
    id: 'tpl-vertical-reel',
    titleCs: 'Vertikální produktový spot 9:16',
    titleEn: 'Vertical Product Reel 9:16',
    category: 'video',
    mode: 'video',
    aspectRatio: '9:16',
    recommendedModelId: 'ltx-2.5',
    prompt:
      'Minimalist matte glass perfume bottle on dark basalt stone, delicate mist spray backlit by warm gold rim light, rotating macro orbit shot, luxury commercial film look',
    negativePrompt: 'label distortion, watermark, harsh clipping, flicker, plastic sheen',
    styleCue: 'Commercial Studio',
    cameraCue: 'Slow Orbit',
  },
  {
    id: 'tpl-editorial-portrait',
    titleCs: 'Editorial portrét 85mm',
    titleEn: 'Editorial Portrait 85mm',
    category: 'portrait',
    mode: 'image',
    aspectRatio: '3:4',
    recommendedModelId: 'flux-realism',
    prompt:
      'Editorial studio portrait of a confident adult designer in tailored charcoal coat, natural skin texture, soft Rembrandt key light with subtle cool rim bounce, 85mm f/1.4 shallow depth of field, Kodak Portra tonal balance',
    negativePrompt: 'plastic skin, extra fingers, distorted eyes, watermark, low detail',
    styleCue: 'Photoreal',
    cameraCue: 'Static Tripod',
  },
  {
    id: 'tpl-brutalist-villa',
    titleCs: 'Minimalistická vila v betonu',
    titleEn: 'Brutalist Glass Villa',
    category: 'architecture',
    mode: 'image',
    aspectRatio: '16:9',
    recommendedModelId: 'flux',
    prompt:
      'Architectural photography of a cantilevered concrete and warm oak villa overlooking calm coastal water at sunset, floor-to-ceiling reflections, clean geometric framing, tilt-shift lens clarity',
    negativePrompt: 'warped lines, oversaturated sky, crowds, text, watermark',
    styleCue: 'Architectural',
    cameraCue: 'Static Tripod',
  },
  {
    id: 'tpl-anime-neon',
    titleCs: 'Animovaná noční tramvaj',
    titleEn: 'Anime Night Tram Loop',
    category: 'flick',
    mode: 'flick',
    aspectRatio: '16:9',
    recommendedModelId: 'flux-anime',
    prompt:
      'Stylized cel-shaded anime film frame, vintage night tram crossing a rain-drenched viaduct glowing with cyan and magenta window reflections, drifting cherry petals, rich painted sky clouds',
    negativePrompt: 'blurry lineart, watermark, deformed perspective, muddy colors',
    styleCue: 'Anime Illustrious',
    cameraCue: 'Smooth Pan',
  },
];

export const AGENT_WORKFLOW_BLUEPRINTS: AgentWorkflowBlueprint[] = [
  {
    id: 'wf-reel-autopilot',
    titleCs: 'Rychlý AI Video Reel (0 Kč)',
    titleEn: 'Zero-Cost Video Reel Pipeline',
    summaryCs:
      'Vylepší prompt, zkusí reálný klip z Hugging Face Space a automaticky složí plynulé video se zvukem a MP4/WebM exportem.',
    summaryEn:
      'Enhances your prompt, probes a free HF Gradio Space for a real clip, and falls back smoothly to interpolated video with audio.',
    mode: 'video',
    stepsCs: [
      'Rozšíření popisu scény o světlo a kameru',
      'Pokus o reálný klip přes Hugging Face Space',
      'Záložní dual-keyframe interpolace + ambientní audio',
      'Export ve skutečném formátu prohlížeče (MP4 / WebM)',
    ],
    stepsEn: [
      'Expand scene description with lighting & camera cues',
      'Attempt real clip from allowlisted HF Gradio Space',
      'Fallback dual-keyframe interpolation + ambient audio',
      'Export in honest browser codec (MP4 / WebM)',
    ],
    recommendedModelId: 'wan-2.2',
    aspectRatio: '9:16',
    duration: '5s',
    starterPrompt:
      'Futuristic glass atrium flooded with warm dawn light, gentle floating dust particles, slow ascending crane shot, serene cinematic mood',
    negativePrompt: 'flicker, watermark, low contrast, shaky camera',
  },
  {
    id: 'wf-cinema-trailer',
    titleCs: 'Filmová upoutávka (16:9)',
    titleEn: 'Cinematic Trailer Shot (16:9)',
    summaryCs:
      'Optimalizováno pro širokoúhlé záběry s hladkou optickou interpolací, filmovou gradací a jemným pulzujícím zvukem.',
    summaryEn:
      'Tuned for widescreen storytelling with smooth optical morphing, filmic color grading, and subtle pulse audio.',
    mode: 'video',
    stepsCs: [
      'Nastavení filmového poměru 16:9 a délky 10s',
      'Generování úvodního i finálního klíčového snímku',
      'Optické prolínání Smooth Morph mezi záběry',
      'Uložení do lokální Galerie (IndexedDB) bez ztráty po F5',
    ],
    stepsEn: [
      'Configure 16:9 cinema ratio and 10s length',
      'Generate opening and climax keyframes',
      'Apply smooth optical morph interpolation',
      'Persist directly to local IndexedDB Gallery',
    ],
    recommendedModelId: 'ltx-2.5',
    aspectRatio: '16:9',
    duration: '10s',
    starterPrompt:
      'Wide anamorphic coastal highway at twilight, classic silver coupe headlights carving through sea fog, dramatic teal-amber grade, 35mm cinema film',
    negativePrompt: 'cartoon, jitter, blown highlights, text overlay',
  },
  {
    id: 'wf-portrait-series',
    titleCs: 'Série vizuálních konceptů (4×)',
    titleEn: 'Concept Art Lookbook (4×)',
    summaryCs:
      'Rychlá příprava čistých fotorealistických nebo ilustrovaných podkladů s možností okamžitého použití jako I2V startovní snímek.',
    summaryEn:
      'Fast photoreal or stylized lookbook frames ready to reuse directly as Image-to-Video starting frames.',
    mode: 'image',
    stepsCs: [
      'Aplikace vyladěného portrétního / architektonického promptu',
      'Využití vlastního ComfyUI nebo bezplatného Zero-Key modelu',
      'Uložení do Galerie a historie generování',
      'Možnost jedním klikem převést do videa (I2V)',
    ],
    stepsEn: [
      'Apply tuned portrait or architectural prompt',
      'Route via self-hosted ComfyUI or Zero-Key cloud',
      'Persist to Gallery and generation history',
      'One-click remix into Image-to-Video',
    ],
    recommendedModelId: 'flux-realism',
    aspectRatio: '3:4',
    duration: '5s',
    starterPrompt:
      'Minimalist ceramic studio workspace in warm afternoon sunlight, handmade linen and stoneware vessels on oak table, crisp architectural photography, 50mm lens',
    negativePrompt: 'messy clutter, harsh flash, watermark, blurry focus',
  },
  {
    id: 'wf-mcp-osint-brief',
    titleCs: 'Agentní výzkum + scénář (MCP)',
    titleEn: 'MCP Research-to-Video Brief',
    summaryCs:
      'Kombinuje veřejná OSINT data z Registru MCP (Wikimedia, arXiv, GitHub, HF) s přímým generováním klipu ve Free Video Lab.',
    summaryEn:
      'Pairs public OSINT tools in the MCP Registry with direct keyframe and video synthesis inside Free Video Lab.',
    mode: 'video',
    stepsCs: [
      'Sestavení strukturovaného vizuálního zadání',
      'Ověření modelů a Space zdraví v Registru MCP',
      'Vygenerování snímků a videa se zvukem',
      'Stažení videa i samostatných PNG snímků',
    ],
    stepsEn: [
      'Structure a concise visual brief',
      'Verify open-weight models & Space health in MCP Registry',
      'Render video clip with audio track',
      'Download final clip plus standalone PNG frames',
    ],
    recommendedModelId: 'wan-2.2',
    aspectRatio: '16:9',
    duration: '5s',
    starterPrompt:
      'Orbital telescope drifting slowly above Earth blue horizon, delicate sunlit cloud arcs, deep space starfield, documentary cinema clarity',
    negativePrompt: 'neon sci-fi clutter, watermark, shaky frame, blurry',
  },
];
