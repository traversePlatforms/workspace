#!/usr/bin/env node
/* The Emails how-tos: markdown + pictures -> PDF (shared/howto/kit.mjs). Run build.sh to take the pictures first.
   Peak's (12 Dec 2026), and since 13 Dec Sixfold's and Surge's, each its own (Matthew: "For Sixfold: ... Emails. For Surge: ... Emails").
   Traverse's Emails app has none (Matthew: "Traverse doesn't need any since its all my stuff"). */
import { buildGuide } from '../../../shared/howto/kit.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const H = dirname(fileURLToPath(import.meta.url)), REPO = join(H, '../../..');
const only = process.argv[2] || '';
if (!only || only === 'peak') await buildGuide({ md: join(H, 'peak-emails-how-to.md'), out: join(H, 'peak-emails-how-to.pdf'), kicker: 'Peak Pickleball · Emails', forWho: 'For Peak’s team',
  brand: { name: 'Peak Pickleball', color: '#1F3D67', accent: '#23C5E2', logo: join(REPO, 'matthew/peak-pickleball-sponsorship/app/peak-logo.png'), logoWhite: true } });
if (!only || only === 'sixfold') await buildGuide({ md: join(H, 'sixfold-emails-how-to.md'), out: join(H, 'sixfold-emails-how-to.pdf'), kicker: 'Sixfold · Emails', forWho: 'For Sixfold’s team',
  brand: { name: 'Sixfold', color: '#0E1512', accent: '#E4703A', logo: join(REPO, 'assistant/home/sixfold/sixfold-mark.svg') } });
if (!only || only === 'surge') await buildGuide({ md: join(H, 'surge-emails-how-to.md'), out: join(H, 'surge-emails-how-to.pdf'), kicker: 'Surge · Emails', forWho: 'For Surge’s team',
  brand: { name: 'Surge', color: '#0a0a0a', accent: '#4abe4a', logo: join(REPO, 'assistant/home/surge/surge-wordmark-white.svg') } });
