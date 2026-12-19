import { AVATAR_OPTIONS } from '@/lib/constants';
import { ROOM_CODE_REGEX, type RoomPlayerProfile } from '@/types/game-room';
import type { AvatarId } from '@/types/kingdom';

export const ROOM_PLAYER_TOKEN_PREFIX = 'pt_room_player_token_';
export const ROOM_KNIGHT_IDENTITY_STORAGE_KEY = 'pt_room_knight_identity_v1';
export const MAIN_KINGDOM_TOKEN_STORAGE_KEY = 'pt_player_token';
export const MAIN_KINGDOM_PROFILE_STORAGE_KEY = 'pt_player_profile';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface RoomKnightIdentity {
  displayName: string;
  avatarId: AvatarId | string;
}

const VALID_AVATAR_IDS = new Set<string>(AVATAR_OPTIONS.map((item) => item.id));
const DEFAULT_AVATAR_ID: string = AVATAR_OPTIONS[0]?.id ?? 'knight-1';

function resolveDefaultStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) {
    return storage;
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function normalizeRoomCode(
  raw: string | string[] | null | undefined,
): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function isValidRoomCode(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return ROOM_CODE_REGEX.test(normalizeRoomCode(raw));
}

export function normalizeAvatarId(raw?: string | null): string {
  const candidate = String(raw ?? '').trim();
  return VALID_AVATAR_IDS.has(candidate) ? candidate : DEFAULT_AVATAR_ID;
}

export function getRoomTokenStorageKey(roomCode: string): string {
  const normalized = normalizeRoomCode(roomCode);
  return `${ROOM_PLAYER_TOKEN_PREFIX}${normalized}`;
}

export function readRoomPlayerToken(
  roomCode: string,
  storage?: StorageLike | null,
): string | null {
  const store = resolveDefaultStorage(storage);
  const normalized = normalizeRoomCode(roomCode);
  if (!store || !normalized) return null;

  try {
    const raw = store.getItem(getRoomTokenStorageKey(normalized));
    const trimmed = raw?.trim() ?? '';
    return trimmed ? trimmed : null;
  } catch {
    return null;
  }
}

export function writeRoomPlayerToken(
  roomCode: string,
  playerToken: string,
  storage?: StorageLike | null,
): void {
  const store = resolveDefaultStorage(storage);
  const normalized = normalizeRoomCode(roomCode);
  const cleanToken = String(playerToken ?? '').trim();
  if (!store || !normalized || !cleanToken) return;

  try {
    store.setItem(getRoomTokenStorageKey(normalized), cleanToken);
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function clearRoomPlayerToken(
  roomCode: string,
  storage?: StorageLike | null,
): void {
  const store = resolveDefaultStorage(storage);
  const normalized = normalizeRoomCode(roomCode);
  if (!store || !normalized) return;

  try {
    store.removeItem(getRoomTokenStorageKey(normalized));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function parseIdentityJson(raw: string | null): RoomKnightIdentity | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      displayName?: unknown;
      avatarId?: unknown;
    } | null;
    if (!parsed || typeof parsed !== 'object') return null;

    const displayName =
      typeof parsed.displayName === 'string' ? parsed.displayName.trim() : '';
    const avatarId = normalizeAvatarId(
      typeof parsed.avatarId === 'string' ? parsed.avatarId : null,
    );

    if (!displayName && typeof parsed.avatarId !== 'string') {
      return null;
    }

    return { displayName, avatarId };
  } catch {
    return null;
  }
}

/**
 * Reads the student's remembered warrior name & avatar for 1-tap entry across QR rooms.
 * Priority:
 * 1. `pt_room_knight_identity_v1` (last identity used in any QR room)
 * 2. `pt_player_profile` (main Kingdom profile fallback, read-only)
 * 3. Empty name + default `knight-1` avatar
 */
export function readRememberedKnightIdentity(
  storage?: StorageLike | null,
): RoomKnightIdentity {
  const store = resolveDefaultStorage(storage);
  if (!store) {
    return { displayName: '', avatarId: DEFAULT_AVATAR_ID };
  }

  try {
    const fromRoomIdentity = parseIdentityJson(
      store.getItem(ROOM_KNIGHT_IDENTITY_STORAGE_KEY),
    );
    if (fromRoomIdentity) {
      if (fromRoomIdentity.displayName) {
        return fromRoomIdentity;
      }
      // If room identity had an avatar but blank name, check main profile for name
      const fallbackMain = parseIdentityJson(
        store.getItem(MAIN_KINGDOM_PROFILE_STORAGE_KEY),
      );
      return {
        displayName: fallbackMain?.displayName ?? '',
        avatarId: fromRoomIdentity.avatarId,
      };
    }

    const fromMainKingdom = parseIdentityJson(
      store.getItem(MAIN_KINGDOM_PROFILE_STORAGE_KEY),
    );
    if (fromMainKingdom) {
      return fromMainKingdom;
    }
  } catch {
    // Ignore storage read failures
  }

  return { displayName: '', avatarId: DEFAULT_AVATAR_ID };
}

export function writeRememberedKnightIdentity(
  identity: RoomKnightIdentity,
  storage?: StorageLike | null,
): void {
  const store = resolveDefaultStorage(storage);
  if (!store) return;

  const cleanName = String(identity.displayName ?? '').trim();
  const cleanAvatarId = normalizeAvatarId(String(identity.avatarId ?? ''));

  try {
    store.setItem(
      ROOM_KNIGHT_IDENTITY_STORAGE_KEY,
      JSON.stringify({
        displayName: cleanName,
        avatarId: cleanAvatarId,
      }),
    );
  } catch {
    // Ignore storage quota / private mode failures
  }
}

/**
 * Persists a student's isolated per-room session token and remembers their chosen
 * warrior identity for future QR rooms WITHOUT ever touching `pt_player_token` or `pt_player_profile`.
 */
export function persistRoomJoinLocally(
  roomCode: string,
  player: Pick<RoomPlayerProfile, 'playerToken' | 'displayName' | 'avatarId'>,
  storage?: StorageLike | null,
): void {
  writeRoomPlayerToken(roomCode, player.playerToken, storage);
  writeRememberedKnightIdentity(
    {
      displayName: player.displayName,
      avatarId: player.avatarId,
    },
    storage,
  );
}
