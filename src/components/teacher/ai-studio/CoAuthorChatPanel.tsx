'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { StudioMessage } from '@/lib/ai-studio/studio-state';

const examples = [
  'Đổi 2 câu cuối sang sắp xếp từ',
  'Thêm 1 câu điền từ có giải thích ngữ pháp',
  'Tăng độ khó câu hỏi lên mức khá',
];

interface Props {
  messages: StudioMessage[];
  offline: boolean;
  busy: boolean;
  onSend: (text: string) => Promise<boolean>;
}

const chipClass =
  'rounded-full border border-stone-200 bg-white px-3 py-1 text-left text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50';

const textareaClass =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 disabled:bg-stone-50 disabled:text-stone-500';

const primaryButtonClass =
  'inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50';

export function CoAuthorChatPanel({ messages, offline, busy, onSend }: Props) {
  const [text, setText] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);

  async function send(content: string) {
    if (!content.trim() || busy) return;
    if (await onSend(content.trim())) setText('');
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }

  const prompts = offline
    ? [...examples.slice(0, 2), 'Đổi tên ải thành Lâu Đài Tri Thức']
    : examples;

  return (
    <div className="space-y-4 text-sm leading-relaxed text-stone-700">
      <p className="text-xs leading-relaxed text-stone-500">
        {offline
          ? 'Demo offline hỗ trợ đổi dạng câu, thêm, xóa và đổi tên ải hoặc quái vật.'
          : 'Mô tả phần cần sửa. AI nhận bản nháp và tối đa 6 tin nhắn gần nhất.'}
      </p>

      <div
        ref={log}
        role="log"
        aria-label="Lịch sử chỉnh sửa"
        aria-live="polite"
        className="max-h-[38dvh] space-y-2.5 overflow-y-auto overscroll-contain"
      >
        {messages.map((message, i) => {
          const isUser = message.role === 'user';
          return (
            <div
              key={i}
              className={`space-y-1.5 rounded-2xl px-3.5 py-2.5 text-sm wrap-anywhere ${
                isUser
                  ? 'ml-6 bg-stone-900 text-white'
                  : 'mr-2 border border-stone-200 bg-stone-50 text-stone-800'
              }`}
            >
              <div className={`text-xs font-semibold ${isUser ? 'text-stone-300' : 'text-stone-500'}`}>
                {isUser ? 'Thầy cô' : offline ? 'Trợ lý demo' : 'Co-Author AI'}
              </div>

              {message.content !== message.summaryVi && (
                <p className="whitespace-pre-line leading-relaxed">{message.content}</p>
              )}

              {message.summaryVi && (
                <div>
                  <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                    {message.summaryVi}
                  </span>
                </div>
              )}

              {message.questions?.map((q) => (
                <div
                  key={q.id}
                  className="space-y-2 rounded-xl border border-stone-200 bg-white p-3.5 text-stone-800"
                >
                  {q.promptVi !== message.content && (
                    <p className="font-medium text-stone-900">{q.promptVi}</p>
                  )}
                  <p className="text-xs text-stone-500">{q.reasonVi}</p>
                  {i === messages.length - 1 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {q.suggestedChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={busy}
                          className={chipClass}
                          onClick={() => void send(chip)}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      <details
        open={!messages.length}
        className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5"
      >
        <summary className="cursor-pointer text-xs font-semibold text-stone-700 select-none">
          Gợi ý chỉnh sửa
        </summary>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {prompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={busy}
              className={chipClass}
              onClick={() => {
                setText(prompt);
                input.current?.focus();
              }}
            >
              {prompt}
            </button>
          ))}
        </div>
      </details>

      <form
        className="space-y-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <label className="block space-y-1.5 text-xs font-medium text-stone-700">
          <span>Yêu cầu chỉnh sửa</span>
          <textarea
            ref={input}
            rows={3}
            maxLength={4000}
            disabled={busy}
            placeholder="Ví dụ, đổi câu 1 sang trắc nghiệm…"
            value={text}
            className={textareaClass}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(text);
              }
            }}
          />
        </label>
        <button
          type="submit"
          className={primaryButtonClass}
          disabled={busy || !text.trim()}
        >
          <Send size={15} aria-hidden /> {busy ? 'Đang xử lý…' : 'Gửi yêu cầu'}
        </button>
      </form>
    </div>
  );
}
