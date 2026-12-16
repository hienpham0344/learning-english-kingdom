import { getKingdomSettings } from '@/server/modules/settings/service';
import * as sessions from './repository';
import { parseSessionReset } from './schema';

export async function resetLeaderboard(input: unknown) {
  const { mode, newSessionName } = parseSessionReset(input);
  const current = await getKingdomSettings();
  const requestedName = newSessionName?.slice(0, 80);
  const sessionName = requestedName || current.session_name;

  if (mode === 'clear_current') {
    await sessions.clearPlayers(current.active_session_id);
    if (requestedName) await sessions.renameSession(current.active_session_id, requestedName);
    return { sessionId: current.active_session_id, sessionName };
  }

  await sessions.deactivateSessions();
  const [created] = await sessions.insertSession(sessionName);
  const sessionId = String(created.id);
  await sessions.setActiveSession(sessionId);
  return { sessionId, sessionName: String(created.name) };
}
