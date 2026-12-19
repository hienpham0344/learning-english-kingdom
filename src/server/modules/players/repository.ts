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
    SELECT p.id, p.session_id, p.display_name, p.score_rev,
      EXISTS (SELECT 1 FROM kingdom_settings k JOIN classroom_sessions cs ON cs.id = k.active_session_id
        WHERE k.id = 1 AND cs.id = p.session_id AND cs.status = 'active' AND cs.is_active = TRUE) AS is_current
    FROM players p
    WHERE player_token = ${requestedToken}
    LIMIT 1
  `;
}

export function updatePlayerIdentity(playerId: string, finalName: string, avatarId: string) {
  return getSql()`
    UPDATE players
    SET
      display_name = ${finalName},
      avatar_id = ${avatarId},
      updated_at = NOW()
    WHERE id = ${playerId}::uuid
      AND EXISTS (SELECT 1 FROM classroom_sessions cs
        WHERE cs.id = players.session_id AND cs.status = 'active' AND cs.is_active = TRUE FOR SHARE)
    RETURNING id
  `;
}

export const updatePlayer = updatePlayerIdentity;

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
    SELECT
      ${sessionId}::uuid,
      ${finalToken},
      ${finalName},
      ${avatarId},
      0,
      0
    FROM classroom_sessions cs
    WHERE cs.id = ${sessionId}::uuid AND cs.status = 'active' AND cs.is_active = TRUE
    FOR SHARE OF cs
  `;
}
