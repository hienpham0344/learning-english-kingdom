import { getSql } from '@/server/db/client';

export function clearPlayers(sessionId: string) {
  return getSql()`
    DELETE FROM players
    WHERE session_id = ${sessionId}::uuid
  `;
}

export function renameSession(sessionId: string, name: string) {
  return getSql()`
    UPDATE classroom_sessions
    SET name = ${name}
    WHERE id = ${sessionId}::uuid
  `;
}

export function deactivateSessions() {
  return getSql()`UPDATE classroom_sessions SET is_active = FALSE WHERE is_active = TRUE`;
}

export function insertSession(name: string) {
  return getSql()`
    INSERT INTO classroom_sessions (name, is_active)
    VALUES (${name}, TRUE)
    RETURNING id, name
  `;
}

export function setActiveSession(sessionId: string) {
  return getSql()`
    UPDATE kingdom_settings
    SET active_session_id = ${sessionId}::uuid, updated_at = NOW()
    WHERE id = 1
  `;
}
