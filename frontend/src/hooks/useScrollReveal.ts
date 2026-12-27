import { useRef } from 'react';

/** The `.reveal` class is handled for the whole site by components/Reveal. This ref remains for pages that still pass one. */
export const useScrollReveal = (_options?: unknown) => useRef<HTMLElement>(null);
