import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NpcAiSettingsTab } from '@/components/teacher/NpcAiSettingsTab';
import type { TeacherSettingsPublic } from '@/types/kingdom';

function makeSettings(overrides: Partial<TeacherSettingsPublic> = {}): TeacherSettingsPublic {
  return {
    npcName: 'Cô Giáo Dẫn Đường',
    npcGreeting: 'Chào mừng các hiệp sĩ lớp 6!',
    npcAvatarId: 'teacher-default',
    sessionId: '00000000-0000-0000-0000-000000000001',
    sessionName: 'Đấu Trường Tiếng Anh 6',
    aiProvider: 'auto',
    hasAiKey: false,
    aiBaseUrl: '',
    aiModel: '',
    preflight: {
      status: 'missing_key',
      keySource: 'none',
      configuredProvider: 'auto',
      resolvedProvider: null,
      resolvedModel: null,
      hasCustomEndpoint: false,
      messageVi: 'Chưa có khóa API cho nhà cung cấp đã chọn.',
    },
    ...overrides,
  };
}

describe('NpcAiSettingsTab decluttered layout', () => {
  it('renders a calm single-column settings card without duplicate preview text or preflight debug table', () => {
    const html = renderToStaticMarkup(
      React.createElement(NpcAiSettingsTab, {
        settings: makeSettings(),
        onSettingsUpdated: () => {},
        onNotify: () => {},
      }),
    );

    expect(html).toContain('Cô giáo hướng dẫn');
    expect(html).toContain('Mã PIN giáo viên');
    expect(html).toContain('Kết nối AI');
    expect(html).toContain('Chưa gắn khóa');
    expect(html).toContain('Lưu thay đổi');

    // No noisy technical preflight debug table or redundant greeting echo box on initial load
    expect(html).not.toContain('Preflight');
    expect(html).not.toContain('Nguồn khóa');
    expect(html).not.toContain('Provider thực tế');
    expect(html).not.toContain('Model thực tế');
    expect(html).not.toContain('Xem trước');
    expect(html).not.toContain('Kiểm tra kết nối');
  });

  it('shows concise connected model summary when AI preflight is ready', () => {
    const html = renderToStaticMarkup(
      React.createElement(NpcAiSettingsTab, {
        settings: makeSettings({
          hasAiKey: true,
          aiProvider: 'gemini',
          preflight: {
            status: 'ready',
            keySource: 'db',
            configuredProvider: 'gemini',
            resolvedProvider: 'gemini',
            resolvedModel: 'gemini-3.5-flash-lite',
            hasCustomEndpoint: false,
            messageVi: 'Sẵn sàng kết nối AI.',
          },
        }),
        onSettingsUpdated: () => {},
        onNotify: () => {},
      }),
    );

    expect(html).toContain('Đã kết nối');
    expect(html).toContain('gemini-3.5-flash-lite · Khóa riêng đã lưu');
  });
});
