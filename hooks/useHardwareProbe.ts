'use client';

import { useState, useEffect, useCallback } from 'react';

export type HardwareTier =
  | 'TIER_1_DISCRETE_GPU'
  | 'TIER_2_INTEGRATED_LAPTOP'
  | 'TIER_3_CLOUD_FALLBACK';

export interface HardwareProbeReport {
  probed: boolean;
  tier: HardwareTier;
  adapterName: string;
  vendor: string;
  architecture: string;
  webgpuSupported: boolean;
  webgl2Supported: boolean;
  sharedArrayBufferSupported: boolean;
  crossOriginIsolated: boolean;
  videoEncoderSupported: boolean;
  audioEncoderSupported: boolean;
  maxBufferSizeBytes: number;
  maxStorageBufferBindingSizeBytes: number;
  estimatedVramBudgetMb: number;
  recommendedResolution: { width: number; height: number; label: string };
  sequentialDisposalRequired: boolean;
  deviceMemoryGb: number;
}

interface GpuAdapterLike {
  name?: string;
  isFallbackAdapter?: boolean;
  info?: {
    vendor?: string;
    architecture?: string;
    device?: string;
    description?: string;
  };
  limits?: {
    maxBufferSize?: number;
    maxStorageBufferBindingSize?: number;
  };
  requestAdapterInfo?: () => Promise<{
    vendor?: string;
    architecture?: string;
    device?: string;
    description?: string;
  }>;
}

interface NavigatorWithGpu extends Navigator {
  gpu?: {
    requestAdapter: (options?: {
      powerPreference?: 'low-power' | 'high-performance';
    }) => Promise<GpuAdapterLike | null>;
  };
  deviceMemory?: number;
}

const DEFAULT_REPORT: HardwareProbeReport = {
  probed: false,
  tier: 'TIER_2_INTEGRATED_LAPTOP',
  adapterName: 'Probing GPU...',
  vendor: '',
  architecture: '',
  webgpuSupported: false,
  webgl2Supported: true,
  sharedArrayBufferSupported: false,
  crossOriginIsolated: false,
  videoEncoderSupported: false,
  audioEncoderSupported: false,
  maxBufferSizeBytes: 0,
  maxStorageBufferBindingSizeBytes: 0,
  estimatedVramBudgetMb: 1024,
  recommendedResolution: { width: 384, height: 256, label: '384x256 Turbo' },
  sequentialDisposalRequired: true,
  deviceMemoryGb: 8,
};

function classifyTier(
  webgpuSupported: boolean,
  isFallback: boolean,
  maxBufferSize: number,
  description: string
): HardwareTier {
  if (!webgpuSupported || isFallback) {
    return 'TIER_3_CLOUD_FALLBACK';
  }
  const lower = description.toLowerCase();
  const isIntegratedHint =
    lower.includes('intel') ||
    lower.includes('iris') ||
    lower.includes('uhd') ||
    lower.includes('radeon graphics') ||
    lower.includes('vega') ||
    lower.includes('swiftshader') ||
    lower.includes('apple m');
  const isDiscreteHint =
    lower.includes('nvidia') ||
    lower.includes('rtx') ||
    lower.includes('gtx') ||
    lower.includes('radeon rx') ||
    lower.includes('arc a7');

  const gbBuffer = maxBufferSize / (1024 * 1024 * 1024);
  if (isDiscreteHint && gbBuffer >= 1.5) {
    return 'TIER_1_DISCRETE_GPU';
  }
  if (gbBuffer >= 3.0 && !isIntegratedHint) {
    return 'TIER_1_DISCRETE_GPU';
  }
  return 'TIER_2_INTEGRATED_LAPTOP';
}

export function useHardwareProbe() {
  const [report, setReport] = useState<HardwareProbeReport>(DEFAULT_REPORT);
  const [isProbing, setIsProbing] = useState(true);

  const runProbe = useCallback(async (showSpinner: boolean = true) => {
    if (typeof window === 'undefined') return;
    if (showSpinner) setIsProbing(true);

    const nav = navigator as NavigatorWithGpu;
    const crossOriginIsolated = Boolean(window.crossOriginIsolated);
    const sharedArrayBufferSupported = typeof SharedArrayBuffer !== 'undefined';
    const videoEncoderSupported = typeof window.VideoEncoder !== 'undefined';
    const audioEncoderSupported = typeof window.AudioEncoder !== 'undefined';
    const deviceMemoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 8;

    let webgl2Supported = false;
    try {
      const testCanvas = document.createElement('canvas');
      webgl2Supported = Boolean(testCanvas.getContext('webgl2'));
    } catch {
      webgl2Supported = false;
    }

    let webgpuSupported = false;
    let adapterName = 'WebGL2 / Canvas Fallback';
    let vendor = '';
    let architecture = '';
    let maxBufferSizeBytes = 0;
    let maxStorageBufferBindingSizeBytes = 0;
    let isFallback = false;

    if (nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
      try {
        const adapter = await nav.gpu.requestAdapter({
          powerPreference: 'low-power',
        });
        if (adapter) {
          webgpuSupported = true;
          isFallback = Boolean(adapter.isFallbackAdapter);
          maxBufferSizeBytes = adapter.limits?.maxBufferSize ?? 268435456;
          maxStorageBufferBindingSizeBytes =
            adapter.limits?.maxStorageBufferBindingSize ?? 134217728;

          let info = adapter.info;
          if (!info && typeof adapter.requestAdapterInfo === 'function') {
            info = await adapter.requestAdapterInfo().catch(() => undefined);
          }

          vendor = info?.vendor || '';
          architecture = info?.architecture || '';
          adapterName =
            info?.description ||
            info?.device ||
            adapter.name ||
            (vendor ? `${vendor} ${architecture}`.trim() : 'WebGPU Compatible Adapter');
        }
      } catch {
        webgpuSupported = false;
      }
    }

    const tier = classifyTier(
      webgpuSupported,
      isFallback,
      maxBufferSizeBytes,
      `${adapterName} ${vendor}`
    );

    const estimatedVramBudgetMb =
      tier === 'TIER_1_DISCRETE_GPU'
        ? Math.min(8192, Math.max(2048, Math.round(maxBufferSizeBytes / (1024 * 1024)) * 2))
        : tier === 'TIER_2_INTEGRATED_LAPTOP'
          ? Math.min(1800, Math.max(768, Math.round(deviceMemoryGb * 160)))
          : 256;

    const recommendedResolution =
      tier === 'TIER_1_DISCRETE_GPU'
        ? { width: 512, height: 288, label: '512x288 Studio' }
        : tier === 'TIER_2_INTEGRATED_LAPTOP'
          ? { width: 384, height: 256, label: '384x256 Turbo' }
          : { width: 320, height: 180, label: '320x180 Safe' };

    setReport({
      probed: true,
      tier,
      adapterName,
      vendor,
      architecture,
      webgpuSupported,
      webgl2Supported,
      sharedArrayBufferSupported,
      crossOriginIsolated,
      videoEncoderSupported,
      audioEncoderSupported,
      maxBufferSizeBytes,
      maxStorageBufferBindingSizeBytes,
      estimatedVramBudgetMb,
      recommendedResolution,
      sequentialDisposalRequired: tier !== 'TIER_1_DISCRETE_GPU',
      deviceMemoryGb,
    });
    setIsProbing(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runProbe(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [runProbe]);

  return { report, isProbing, reprobe: () => runProbe(true) };
}

export function getTierLabel(tier: HardwareTier): string {
  switch (tier) {
    case 'TIER_1_DISCRETE_GPU':
      return 'Tier 1 Discrete GPU';
    case 'TIER_2_INTEGRATED_LAPTOP':
      return 'Tier 2 Integrated Laptop';
    case 'TIER_3_CLOUD_FALLBACK':
      return 'Tier 3 Cloud / Safe Fallback';
  }
}
