#!/usr/bin/env node
/* The homes how-to: markdown + pictures -> PDF (shared/howto/kit.mjs). Run build.sh to take the pictures first. */
import { buildGuide } from '../../../shared/howto/kit.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const H = dirname(fileURLToPath(import.meta.url));
await buildGuide({ md: join(H, 'homes-how-to.md'), out: join(H, 'homes-how-to.pdf'), title: 'How to use the homes', kicker: 'Traverse · home pages', forWho: 'For Matthew',
  brand: { mark: 'traverse', name: 'Traverse', color: '#13294b', accent: '#d6400c' } });
