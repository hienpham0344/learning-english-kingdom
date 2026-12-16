import crypto from 'node:crypto';
import { AVATAR_OPTIONS, AVATAR_SPRITES } from '@/lib/constants';
import { badRequest } from '@/server/http/errors';
import { getSessionLeaderboardEntries } from '@/server/modules/leaderboard/service';
import { getKingdomSettings } from '@/server/modules/settings/service';
import { mapPlayerProfile } from './mapper';
import * as players from './repository';

export async function getPlayerProfileInSession(playerToken: string, sessionId: string) {
  if (!playerToken) return null;
  const [row] = await players.findProfile(playerToken, sessionId);
  if (!row) return null;
  return mapPlayerProfile(row, await getSessionLeaderboardEntries(sessionId));
}

async function resolveUniqueDisplayName(
  sessionId: string,
  desiredName: string,
  excludePlayerId?: string,
): Promise<string> {
  const baseName = desiredName.replace(/\s+/g, ' ').trim().slice(0, 32);
  const existingRows = await players.listNames(sessionId, excludePlayerId);
  const takenLower = new Set(
    existingRows.map((r) => String(r.display_name).trim().toLowerCase()),
  );

  if (!takenLower.has(baseName.toLowerCase())) {
    return baseName;
  }

  let suffix = 2;
  while (suffix < 500) {
    const candidate = `${baseName} #${suffix}`;
    if (!takenLower.has(candidate.toLowerCase())) {
      return candidate;
    }
    suffix += 1;
  }

  return `${baseName} #${Math.floor(Math.random() * 900 + 100)}`;
}

export async function joinPlayer(body: {
  displayName?: string;
  avatarId?: string;
  playerToken?: string;
}) {
  const rawName = (body.displayName ?? '').replace(/\s+/g, ' ').trim();
  if (!rawName) throw badRequest('Vui lòng nhập tên hiệp sĩ của em!');

  const avatarId = body.avatarId && AVATAR_SPRITES[body.avatarId]
    ? body.avatarId : AVATAR_OPTIONS[0].id;
  const requestedToken = (body.playerToken ?? '').trim();
  const { active_session_id: sessionId } = await getKingdomSettings();

  const [existing] = requestedToken ? await players.findPlayerByToken(requestedToken) : [];
  if (existing && String(existing.session_id) === sessionId) {
    const id = String(existing.id);
    const name = await resolveUniqueDisplayName(sessionId, rawName, id);
    await players.updatePlayer(id, name, avatarId);
    return { player: await getPlayerProfileInSession(requestedToken, sessionId) };
  }

  const token = requestedToken && !existing ? requestedToken : crypto.randomUUID();
  const name = await resolveUniqueDisplayName(sessionId, rawName);
  await players.insertPlayer(sessionId, token, name, avatarId);
  return { player: await getPlayerProfileInSession(token, sessionId) };
}
