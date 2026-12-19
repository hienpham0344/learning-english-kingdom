import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { ensureSessionSettings } from '@/server/db/seed';
import { mapSettingsRow, type KingdomSettingsRow } from './mapper';
import { readSettings } from './repository';

export async function getKingdomSettings(): Promise<KingdomSettingsRow> {
  await ensureSchemaAndSeed();
  let [row] = await readSettings();
  if (!row?.session_name) {
    await ensureSessionSettings();
    [row] = await readSettings();
    if (!row?.session_name) throw new Error('Active classroom missing after initialization');
  }
  return mapSettingsRow(row);
}
