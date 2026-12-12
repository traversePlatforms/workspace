#!/usr/bin/env node
/* The Documents how-to: markdown + pictures -> PDF (shared/howto/kit.mjs). Run build.sh to take the pictures first.
   The PDF goes up as docs-private/how-to-use.pdf (0600) beside the index; the gate serves it at /docs-6c1f4e/how-to-use.pdf to Matthew's session. */
import { buildGuide } from '../../../shared/howto/kit.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const H = dirname(fileURLToPath(import.meta.url));
await buildGuide({ md: join(H, 'documents-how-to.md'), out: join(H, 'documents-how-to.pdf'), title: 'How to use Documents', kicker: 'Documents · every company', forWho: 'For Matthew',
  brand: { mark: 'traverse', name: 'Traverse', color: '#13294b', accent: '#d6400c' } });
