import type { Metadata, Viewport } from "next";
import {
  Atkinson_Hyperlegible,
  Courier_Prime,
  Kalam,
  Young_Serif,
} from "next/font/google";
import "./globals.css";

/**
 * Fonts are loaded ONLY here (server layout), so client components and
 * Vitest component tests never import `next/font/google`.
 *
 * Notebook set: Young Serif (headings), Atkinson Hyperlegible (body),
 * Courier Prime (typewritten time + labels), Kalam (red-pen margin notes).
 */
const fontBody = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--nf-body",
  display: "swap",
});

const fontDisplay = Young_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--nf-display",
  display: "swap",
});

const fontMono = Courier_Prime({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--nf-mono",
  display: "swap",
});

const fontHand = Kalam({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--nf-hand",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Why Later?",
  description:
    "Why Later? is a calm anti-doomscroll rescue: one tap interrupts the scroll and turns it into a 5-minute micro-step.",
  manifest: "/manifest.json",
  applicationName: "Why Later?",
  icons: {
    icon: "/icon.svg",
    apple: "/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    title: "Why Later?",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#f3efe4",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${fontBody.variable} ${fontDisplay.variable} ${fontMono.variable} ${fontHand.variable}`}>
        <div className="app-shell">{children}</div>
      </body>
    </html>
  );
}
