'use client';

import { useEffect } from 'react';
import { start } from '@/film/clock';

export default function Smooth() { useEffect(() => start(), []); return null; }
