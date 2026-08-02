import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Photography Buddy",
  description: "Client management and quote calculator for photographers and creatives",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased dark">
      <body className="min-h-full bg-[#0a0f0d] font-sans text-zinc-100">{children}</body>
    </html>
  );
}
