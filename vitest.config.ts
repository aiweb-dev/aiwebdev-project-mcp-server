import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest({
      // The top level of wrangler.jsonc is production; D1 and KV are simulated locally.
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        // Test-only values; these override wrangler.jsonc vars and anything in .dev.vars.
        // The development environment, as `pnpm dev` runs it.
        bindings: {
          ENVIRONMENT: 'development',
          RESOURCE_URL: 'http://localhost:8787/mcp',
          AUTH_SERVER_URL: 'http://localhost:8787',
          AUTH_SECRET: 'test-secret',
          PERSONA_PASSWORD_ADMIN: 'admin-pw-test',
          PERSONA_PASSWORD_MEMBER: 'member-pw-test',
          PERSONA_PASSWORD_VIEWER: 'viewer-pw-test',
        },
      },
    }),
  ],
  test: {
    setupFiles: ['./test/setup.ts'],
  },
});
