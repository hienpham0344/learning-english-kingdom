import { NPC_TEACHER_SPRITE, SCHOOL_NAME } from '@/lib/constants';
import { getPlayerProfileInSession } from '@/server/modules/players/service';
import { getPublishedRegularQuestionCount } from '@/server/modules/questions/service';
import { getKingdomSettings } from '@/server/modules/settings/service';
import { mapStageSummaryRow } from '@/server/modules/stages/mapper';
import type { KingdomStateResponse } from '@/types/kingdom';
import { listPublishedStages } from './repository';

export async function getKingdomState(playerToken: string): Promise<KingdomStateResponse> {
  const settings = await getKingdomSettings();
  const player = await getPlayerProfileInSession(playerToken, settings.active_session_id);
  const [royalQuestionCount, stageRows] = await Promise.all([
    getPublishedRegularQuestionCount(settings.active_session_id),
    listPublishedStages(player?.id, settings.active_session_id),
  ]);
  const stages = stageRows.map((row) => mapStageSummaryRow(row, royalQuestionCount));

  return {
    sessionId: settings.active_session_id,
    sessionName: settings.session_name,
    schoolName: SCHOOL_NAME,
    npcName: settings.npc_name,
    npcGreeting: settings.npc_greeting,
    npcAvatarUrl: NPC_TEACHER_SPRITE,
    stages,
    player,
  };
}
