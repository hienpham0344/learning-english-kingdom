import type { Metadata } from 'next';
import { Chakra_Petch, Nunito, VT323 } from 'next/font/google';
import './globals.css';

const fontPixel = VT323({
  weight: '400',
  subsets: ['latin', 'vietnamese'],
  variable: '--font-pixel',
  display: 'swap',
});

const fontHeading = Chakra_Petch({
  weight: ['500', '600', '700'],
  subsets: ['latin', 'vietnamese'],
  variable: '--font-heading',
  display: 'swap',
});

const fontBody = Nunito({
  weight: ['400', '600', '700', '800'],
  subsets: ['latin', 'vietnamese'],
  variable: '--font-body',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Tiểu Vương Quốc Phước Tân — Đấu Trường Tiếng Anh 6',
  description:
    'Đấu trường RPG Pixel 16-bit chinh phục Tiếng Anh lớp 6 cùng Tiểu Vương Quốc Phước Tân.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${fontPixel.variable} ${fontHeading.variable} ${fontBody.variable}`}
    >
      <body className="min-h-screen bg-[#0f1526] font-sans text-slate-100 antialiased selection:bg-amber-400/30 selection:text-amber-100">
        {children}
      </body>
    </html>
  );
}
