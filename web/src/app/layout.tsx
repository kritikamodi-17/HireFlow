import type { Metadata } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { DemoBanner } from "@/components/DemoBanner";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "HireFlow",
  description: "AI-assisted recruiting platform demo",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${dmSans.variable} ${fraunces.variable}`}>
        <DemoBanner />
        {children}
      </body>
    </html>
  );
}
