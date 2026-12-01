import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** Separate config for `npm run check:offers` (needs database access, so it is not part of `npm test`). */
export default defineConfig({
    resolve: {
        alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    test: {
        environment: 'node',
        include: ['scripts/check-offers.check.ts'],
    },
});
