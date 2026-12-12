#!/usr/bin/env node
/* The Posts how-to (one guide for every company's Posts app): markdown + pictures -> PDF (shared/howto/kit.mjs). build.sh takes the pictures first. */
import { buildGuide } from '../../../shared/howto/kit.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const H = dirname(fileURLToPath(import.meta.url));
await buildGuide({ md: join(H, 'posts-how-to.md'), out: join(H, 'posts-how-to.pdf'), kicker: 'Posts · every company', forWho: 'For approvers and drafters',
  brand: { mark: 'traverse', name: 'Traverse', color: '#13294b', accent: '#d6400c' } });
