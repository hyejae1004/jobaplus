import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "JobA!+",
  description: "내 정보 기반 교육·취업 추천 웹앱"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <header className="topbar">
          <div>
            <span className="brand-mark">J+</span>
            <strong>잡아플러스</strong>
            <span>내 정보 기반 교육·취업 추천</span>
          </div>
          <nav>
            <Link href="/">인트로</Link>
            <Link href="/admin">관리자</Link>
            <Link href="/recommendations">사용자추천</Link>
            <Link href="/apply">신청/이력서</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
