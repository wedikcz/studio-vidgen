import type { Variants } from 'motion/react';

export type SlideDirection = -1 | 0 | 1;

export interface TabTransitionSpec extends Variants {
  enter: (direction: SlideDirection) => { opacity: number; x: number };
  center: { opacity: number; x: number };
  exit: (direction: SlideDirection) => { opacity: number; x: number };
}

/**
 * Compute directional slide sign (+1 forward/right-to-left, -1 backward/left-to-right).
 */
export function computeTabDirection<T>(
  orderedIds: readonly T[],
  previousId: T,
  nextId: T
): SlideDirection {
  if (previousId === nextId) return 0;
  const prevIndex = orderedIds.indexOf(previousId);
  const nextIndex = orderedIds.indexOf(nextId);
  if (prevIndex === -1 || nextIndex === -1 || prevIndex === nextIndex) {
    return 1;
  }
  return nextIndex > prevIndex ? 1 : -1;
}

/**
 * GPU-friendly fade + horizontal slide variants for Framer Motion (`motion/react`).
 */
export function createTabSlideVariants(distancePx: number = 18): TabTransitionSpec {
  const safeDistance = Number.isFinite(distancePx) && distancePx >= 0 ? distancePx : 18;
  return {
    enter: (direction: SlideDirection) => ({
      opacity: 0,
      x: direction === 0 ? 0 : direction > 0 ? safeDistance : -safeDistance,
    }),
    center: {
      opacity: 1,
      x: 0,
    },
    exit: (direction: SlideDirection) => ({
      opacity: 0,
      x: direction === 0 ? 0 : direction > 0 ? -safeDistance : safeDistance,
    }),
  };
}

export const TAB_SPRING_TRANSITION = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const TAB_INDICATOR_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.7,
};
