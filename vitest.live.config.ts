import { defineConfig } from 'vitest/config';

// Live checks against the real Firestore project. Run: npm run test:live (needs network; leaves a few test documents).
export default defineConfig({ test: { environment: 'node', include: ['tests/live/**/*.live.ts'], testTimeout: 60000 } });
