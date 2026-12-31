'use client';

import { useEffect } from 'react';
import { start } from '@/film/clock';

/** Gives the wheel the same weight on every page. Fingers, keys and the scrollbar stay with the browser. */
export default function Smooth() { useEffect(() => start(), []); return null; }
