import type { Metadata } from "next";
import { Figtree, Jacquard_24 } from "next/font/google";
import "./globals.css";
import { env } from "@/lib/env";
import { ThemeScript } from "@/components/layout/ThemeToggle";
import { OfflineBanner } from "@/components/states/OfflineBanner";

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-figtree",
  display: "swap",
});

const jacquard = Jacquard_24({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-jacquard",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_APP_URL),
  title: {
    default: "Zonbify — Create your zone. Change your world.",
    template: "%s · Zonbify",
  },
  description:
    "Zonbify helps local communities discover Zones, learn skills, team up and turn real problems into quests with proof of work.",
  icons: {
    icon: [
      { url: "/brand/icons/favicon.ico" },
      { url: "/brand/icons/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/brand/icons/apple-touch-icon.png",
  },
  openGraph: {
    title: "Zonbify — Create your zone. Change your world.",
    description:
      "Discover local Zones, learn useful skills, team up and take on real-world quests together.",
    images: [{ url: "/brand/social/og-image-1200x630.png", width: 1200, height: 630 }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    images: ["/brand/social/og-image-1200x630.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${figtree.variable} ${jacquard.variable}`}>
      <body>
        <ThemeScript />
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <OfflineBanner />
        {children}
      </body>
    </html>
  );
}
