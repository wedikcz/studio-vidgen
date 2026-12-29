'use client';

import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  createTabSlideVariants,
  type SlideDirection,
  TAB_SPRING_TRANSITION,
} from '@/lib/tabMotion';

interface AnimatedTabPanelProps {
  tabKey: string;
  direction?: SlideDirection;
  distancePx?: number;
  className?: string;
  children: React.ReactNode;
}

export default function AnimatedTabPanel({
  tabKey,
  direction = 1,
  distancePx = 18,
  className = '',
  children,
}: AnimatedTabPanelProps) {
  const variants = useMemo(() => createTabSlideVariants(distancePx), [distancePx]);

  return (
    <AnimatePresence mode="wait" custom={direction} initial={false}>
      <motion.div
        key={tabKey}
        custom={direction}
        variants={variants}
        initial="enter"
        animate="center"
        exit="exit"
        transition={TAB_SPRING_TRANSITION}
        className={`will-change-transform ${className}`.trim()}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
