import { DEFAULT_SESSION_NAME } from '@/lib/constants';
import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { insertSession, setActiveSession } from '@/server/modules/sessions/repository';
import { mapSettingsRow, type KingdomSettingsRow } from './mapper';
import { readSettings } from './repository';

export async function getKingdomSettings(): Promise<KingdomSettingsRow> {
  await ensureSchemaAndSeed();
  const [row] = await readSettings();
  if (!row) throw new Error('kingdom_settings row missing after initialization');

  if (!row.session_name) {
    // Repair a dangling session reference before serving the workspace.
    const [session] = await insertSession(DEFAULT_SESSION_NAME);
    await setActiveSession(String(session.id));
    return mapSettingsRow({ ...row, active_session_id: session.id, session_name: session.name });
  }
  return mapSettingsRow(row);
}
