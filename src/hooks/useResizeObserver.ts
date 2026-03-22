// =============================================================================
// useResizeObserver — Tracks container element dimensions
// Used to make D3 charts responsive without fixed pixel sizes.
// =============================================================================

import { useState, useEffect, type RefObject } from 'react';
import type { Dimensions } from '../types';

export function useResizeObserver(ref: RefObject<HTMLElement | null>): Dimensions {
  const [dimensions, setDimensions] = useState<Dimensions>({ width: 600, height: 300 });

  useEffect(() => {
    if (!ref.current) return;

    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        setDimensions({ width: Math.floor(width), height: Math.floor(height) });
      }
    });

    observer.observe(ref.current);
    // Read initial size
    const { width, height } = ref.current.getBoundingClientRect();
    if (width > 0) setDimensions({ width: Math.floor(width), height: Math.floor(height) });

    return () => observer.disconnect();
  }, [ref]);

  return dimensions;
}
