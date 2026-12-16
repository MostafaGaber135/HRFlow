// Zod can compile its checks with `new Function`, which the Content Security Policy forbids. Import this before
// anything that defines a schema.
import { z } from 'zod';

z.config({ jitless: true });
