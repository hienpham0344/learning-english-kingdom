import { getSql } from '@/server/db/client';

export function findProfile(playerToken: string, sessionId: string) {
  return getSql()`
    SELECT
      id,
      session_id,
      player_token,
      display_name,
      avatar_id,
      total_score,
      stages_cleared
    FROM players
    WHERE player_token = ${playerToken}
      AND session_id = ${sessionId}::uuid
    LIMIT 1
  `;
}

export function listNames(sessionId: string, excludePlayerId?: string) {
  if (excludePlayerId) {
    return getSql()`
      SELECT display_name
      FROM players
      WHERE session_id = ${sessionId}::uuid
        AND id <> ${excludePlayerId}::uuid
    `;
  }
  return getSql()`
    SELECT display_name
    FROM players
    WHERE session_id = ${sessionId}::uuid
  `;
}

export function findPlayerByToken(requestedToken: string) {
  return getSql()`
    SELECT id, session_id, display_name
    FROM players
    WHERE player_token = ${requestedToken}
    LIMIT 1
  `;
}

export function updatePlayer(playerId: string, finalName: string, avatarId: string) {
  return getSql()`
    UPDATE players
    SET
      display_name = ${finalName},
      avatar_id = ${avatarId},
      updated_at = NOW()
    WHERE id = ${playerId}::uuid
  `;
}

export function insertPlayer(
  sessionId: string,
  finalToken: string,
  finalName: string,
  avatarId: string,
) {
  return getSql()`
    INSERT INTO players (
      session_id,
      player_token,
      display_name,
      avatar_id,
      total_score,
      stages_cleared
    )
    VALUES (
      ${sessionId}::uuid,
      ${finalToken},
      ${finalName},
      ${avatarId},
      0,
      0
    )
  `;
}
