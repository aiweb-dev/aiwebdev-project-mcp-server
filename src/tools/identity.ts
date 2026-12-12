import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { findPersona } from '../personas.js';
import type { Store } from '../store.js';

// A client asks the server who it is rather than decoding its access token:
// to a client the token is opaque (in production it isn't even a JWT).
export function registerIdentityTools(server: McpServer, store: Store) {
  server.registerTool(
    'whoami',
    {
      description:
        'Who the current user is in the issue tracker: their persona id, display name and role (admin, member or viewer). Any role may call it.',
      inputSchema: z.object({}),
    },
    async () => {
      const identity = store.identity();
      if (!identity) {
        return { content: [{ type: 'text' as const, text: 'Not signed in.' }], isError: true };
      }
      const result = { id: identity.id, name: findPersona(identity.id)?.name ?? identity.id, role: identity.role };
      return { content: [{ type: 'text' as const, text: JSON.stringify(result) }] };
    },
  );
}
