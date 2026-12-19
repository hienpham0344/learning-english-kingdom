'use client';

import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Send, Sparkles } from 'lucide-react';
import { PixelBadge, PixelButton, PixelFrame, PixelInput, PixelSelect } from '@/components/pixel/PixelFrame';
import { chatResponseSchema, MAX_STUDENT_TEXT } from '@/lib/ai-studio/npc-schemas';
import { getTutorSourceBadge } from '@/lib/ai-studio/tutor-badge';
import type { StageSummary } from '@/types/kingdom';
import type { NpcChatRequest, NpcChatResponse } from '@/types/npc-tutor';

interface Props {
  npcName: string;
  stages?: StageSummary[];
  playerToken?: string;
  inActiveBattle?: boolean;
  onShowGuide: () => void;
}

const starters = ['Ôn từ vựng ải này', 'Đố em 1 câu nhanh!', 'Mẹo ngữ pháp dễ nhớ'];
type Exchange = { student: string; teacher: NpcChatResponse };

export function TeacherStudyChatPanel({ inActiveBattle, onShowGuide, ...props }: Props) {
  if (inActiveBattle) return (
    <PixelFrame variant="parchment" className="space-y-3 p-4 text-sm leading-relaxed">
      <p className="font-bold text-[#85400e]">{props.npcName}</p>
      <p>Em đang trong trận đấu! Hãy hoàn thành ải rồi ra Bản Đồ ôn bài cùng cô nhé.</p>
      <PixelButton type="button" variant="gold" onClick={onShowGuide}>
        <BookOpen size={18} aria-hidden /> Mở Cẩm Nang Hiệp Sĩ
      </PixelButton>
    </PixelFrame>
  );
  return <StudySession key={props.playerToken} {...props} />;
}

function StudySession({ stages = [], playerToken, npcName }: Pick<Props, 'stages' | 'playerToken' | 'npcName'>) {
  const [stageId, setStageId] = useState('');
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<Exchange[]>([]);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);
  const composing = useRef(false);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [history, pending]);

  function changeStage(id: string) {
    controller.current?.abort();
    controller.current = null;
    setStageId(id);
    setPending('');
    setError('');
    setHistory([]);
  }

  async function send(input: NpcChatRequest, student: string) {
    if (!student.trim() || controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setPending(student);
    setError('');
    try {
      const response = await fetch('/api/ai/npc-chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: request.signal,
        body: JSON.stringify({ ...input, stageId: stageId || undefined, playerToken }),
      });
      const data: unknown = await response.json();
      if (request.signal.aborted || request !== controller.current) return;
      if (!response.ok) {
        setError(data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
          ? data.error : 'Cô đang bận, em thử lại nhé!');
        return;
      }
      const teacher = chatResponseSchema.parse(data);
      setHistory((prev) => [...prev.slice(-19), { student, teacher }]);
      if ('message' in input) setMessage((value) => value.trim() === input.message ? '' : value);
    } catch {
      if (!request.signal.aborted) setError('Cô chưa nhận được câu hỏi. Em thử gửi lại nhé!');
    } finally {
      if (request === controller.current && !request.signal.aborted) {
        controller.current = null;
        setPending('');
      }
    }
  }

  return (
    <section aria-label="Hỏi bài cô giáo" className="min-w-0 space-y-3 text-sm leading-relaxed text-[#2a170e]">
      <label className="block font-bold">Nội dung ôn tập
        <PixelSelect className="mt-1 w-full min-w-0" value={stageId} onChange={(e) => changeStage(e.target.value)}>
          <option value="">Ôn chung Tiếng Anh Lớp 6</option>
          {stages.filter((stage) => stage.isPublished).map((stage) =>
            <option key={stage.id} value={stage.id}>{stage.title}</option>)}
        </PixelSelect>
      </label>
      {!history.length && <div className="flex flex-wrap gap-2">
        {starters.map((starter) => <PixelButton type="button" variant="tile" key={starter} disabled={!!pending}
          className="min-h-[44px] px-3! py-2 text-left text-sm! leading-relaxed!"
          onClick={() => void send({ message: starter }, starter)}>{starter}</PixelButton>)}
      </div>}
      <div ref={log} role="log" aria-label="Cuộc trò chuyện" aria-live="polite"
        className="max-h-[40dvh] space-y-3 overflow-y-auto overscroll-contain pr-1 wrap-anywhere">
        {history.map(({ student, teacher }, i) => {
          const badge = getTutorSourceBadge(teacher.source);
          return (
            <div key={teacher.turnId} className="space-y-2">
              <p className="ml-auto w-fit max-w-[90%] border-l-4 border-blue-800 bg-blue-50 px-3 py-2 font-semibold">
                {student}
              </p>
              <PixelFrame variant="parchment" className="space-y-2 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-[#85400e]">{teacher.npcName}</strong>
                  <PixelBadge variant={badge.isLiveAi ? 'royal' : 'wood'} className="text-sm! leading-relaxed!">
                    {badge.labelVi}
                  </PixelBadge>
                </div>
                <p className="whitespace-pre-line">{teacher.reply}</p>
                <div className="space-y-2 border-l-4 border-[#b45309] bg-[#ffefbd] p-3">
                  {teacher.quizSource && teacher.quizSource !== teacher.source && (
                    <PixelBadge variant="wood" className="text-sm! leading-relaxed!">CÂU ĐỐ LUYỆN TẬP OFFLINE</PixelBadge>
                  )}
                  <p className="font-bold">{teacher.followUpQuestion}</p>
                  {i === history.length - 1 && <div className="flex flex-wrap gap-2">
                    {teacher.quickReplies.map((choice) => (
                      <PixelButton key={choice.id} type="button" variant="royal" disabled={!!pending}
                        className="min-h-[44px] min-w-0 px-3! py-2 text-left text-sm! leading-relaxed! whitespace-normal"
                        onClick={() => void send({ turnId: teacher.turnId, choiceId: choice.id }, choice.label)}>
                        {choice.label}
                      </PixelButton>
                    ))}
                  </div>}
                </div>
              </PixelFrame>
            </div>
          );
        })}
        {pending && <div className="space-y-1">
          <p className="text-right font-bold">{pending}</p>
          <p className="flex items-center gap-2"><Sparkles size={16} aria-hidden /> {npcName} đang soạn lời nhắn…</p>
        </div>}
      </div>
      {error && <p role="alert" className="border-l-4 border-rose-800 bg-rose-50 p-2 text-rose-900">{error}</p>}
      <form className="flex items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        const text = message.trim();
        if (!composing.current && text) void send({ message: text }, text);
      }}>
        <label className="min-w-0 flex-1 font-bold">Câu hỏi của em
          <PixelInput className="mt-1 w-full" maxLength={MAX_STUDENT_TEXT} value={message} autoComplete="off"
            placeholder="Ví dụ, khi nào dùng does?" onChange={(e) => setMessage(e.target.value)}
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={() => { composing.current = false; }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.nativeEvent.isComposing) e.stopPropagation();
              if (e.key !== 'Enter') return;
              e.preventDefault();
              if (!composing.current && !e.nativeEvent.isComposing && e.keyCode !== 229 && !e.repeat) {
                e.currentTarget.form?.requestSubmit();
              }
            }} />
        </label>
        <PixelButton type="submit" variant="emerald" disabled={!message.trim() || !!pending} className="min-h-[44px]">
          <Send size={16} aria-hidden /> Gửi
        </PixelButton>
      </form>
    </section>
  );
}
