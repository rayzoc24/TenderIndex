import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TenderIndex — India Infrastructure Cost Benchmarking Terminal",
  description:
    "Project-level Indian infrastructure cost benchmarking database normalized to April 2026 (Base 2011-12 WPI).",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans bg-[#0B0F17] text-[#F1F5F9] min-h-screen selection:bg-[#38BDF8]/25 selection:text-[#F1F5F9]">
        {children}
      </body>
    </html>
  );
}
