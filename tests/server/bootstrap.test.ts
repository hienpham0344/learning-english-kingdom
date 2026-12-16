import { afterEach, expect, it, vi } from 'vitest';
import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import * as client from '@/server/db/client';
import * as schema from '@/server/db/schema';
import * as seed from '@/server/db/seed';

afterEach(() => {
  vi.restoreAllMocks();
  globalThis.__ptEnsureSeedPromise = undefined;
});

it('shares concurrent bootstrap work and retries a failed seed on the next request', async () => {
  vi.spyOn(client, 'getSql').mockReturnValue(vi.fn());
  const migrate = vi.spyOn(schema, 'ensureSchema').mockResolvedValue(undefined);
  const populate = vi.spyOn(seed, 'seedDatabase')
    .mockRejectedValueOnce(new Error('seed failed'))
    .mockResolvedValue(undefined);

  const first = await Promise.allSettled([ensureSchemaAndSeed(), ensureSchemaAndSeed()]);
  expect(first.map((result) => result.status)).toEqual(['rejected', 'rejected']);
  expect(migrate).toHaveBeenCalledTimes(1);
  expect(populate).toHaveBeenCalledTimes(1);

  await Promise.all([ensureSchemaAndSeed(), ensureSchemaAndSeed()]);
  await ensureSchemaAndSeed();
  expect(migrate).toHaveBeenCalledTimes(2);
  expect(populate).toHaveBeenCalledTimes(2);
});
