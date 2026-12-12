import { describe, expect, it } from 'vitest';
import { mcp, toolText } from './helpers.js';
import { devToken } from './setup.js';

// Persona-login (OAuth) callers are covered in login.test.ts.
describe('mcp-authorization: caller identity tool', () => {
  it('reports a dev-token caller', async () => {
    const token = await devToken('user-alice', 'admin');
    const res = await mcp(token, 'tools/call', { name: 'whoami', arguments: {} });
    expect(JSON.parse(toolText(res.body))).toEqual({ id: 'user-alice', name: 'Alice', role: 'admin' });
  });

  it('is listed for every role', async () => {
    const token = await devToken('user-carol', 'viewer');
    const res = await mcp(token, 'tools/list');
    expect(res.body?.result.tools.map((t: { name: string }) => t.name)).toContain('whoami');
  });

  it('never echoes the token', async () => {
    const token = await devToken('user-bob', 'member');
    const res = await mcp(token, 'tools/call', { name: 'whoami', arguments: {} });
    expect(toolText(res.body)).not.toContain(token);
  });
});
