#!/usr/bin/env node
/* Peak's Emails how-to: markdown + pictures -> PDF (shared/howto/kit.mjs). Run build.sh to take the pictures first. */
import { buildGuide } from '../../../shared/howto/kit.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const H = dirname(fileURLToPath(import.meta.url));
await buildGuide({ md: join(H, 'peak-emails-how-to.md'), out: join(H, 'peak-emails-how-to.pdf'), kicker: 'Peak Pickleball · Emails', forWho: 'For Peak’s team',
  brand: { name: 'Peak Pickleball', color: '#1F3D67', accent: '#23C5E2', logo: join(H, '../../../matthew/peak-pickleball-sponsorship/app/peak-logo.png'), logoWhite: true } });
