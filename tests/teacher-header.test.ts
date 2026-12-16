import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TeacherHeader } from '@/components/teacher/TeacherPinGate';

describe('TeacherHeader', () => {
  it('shows workspace navigation and logout without a session badge or duplicate leaderboard', () => {
    const sessionName = 'Lớp 6A – Ca sáng';
    const html = renderToStaticMarkup(
      createElement(TeacherHeader, {
        sessionName,
        onLogout: () => {},
        navigation: createElement('nav', null, 'Bộ câu hỏi'),
      }),
    );

    expect(html).toContain('Giáo viên');
    expect(html).toContain('THCS Phước Tân');
    expect(html).toContain('<nav>Bộ câu hỏi</nav>');
    expect(html).toContain('href="/"');
    expect(html).toContain('Trang học sinh');
    expect(html).toContain('Đăng xuất');
    expect(html).not.toContain(sessionName);
    expect(html).not.toContain('Bảng xếp hạng');
    expect(html).not.toContain('href="/leaderboard"');
    expect(html).not.toContain('overflow-x-auto');
  });

  it('links to the student page and leaderboard before login', () => {
    const html = renderToStaticMarkup(createElement(TeacherHeader));

    expect(html).toContain('href="/"');
    expect(html).toContain('Trang học sinh');
    expect(html).toContain('href="/leaderboard"');
    expect(html).toContain('Bảng xếp hạng');
    expect(html).not.toContain('Đăng xuất');
  });
});
