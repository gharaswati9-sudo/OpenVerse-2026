import ShapeGrid from "@/components/ui/ShapeGrid";
import type { Metadata } from "next";
import { Figtree, Jacquard_24 } from "next/font/google";
import "./globals.css";
import { env } from "@/lib/env";
import { ThemeScript } from "@/components/layout/ThemeScript";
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
    "Find or create a Zone, host a game night and compare verified scores with your community.",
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
      "Find or create a Zone, host a game night and compare verified scores with your community.",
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
        <div className="site-grid" aria-hidden="true">
          <ShapeGrid
            shape="hexagon"
            direction="diagonal"
            lineColor="#000000"
            hoverColor="#000000"
            hoverFillColor="#000000"
            fillOpacity={0.5}
            cellSize={30}
            speed={0.5}
            tiltX={5}
            tiltY={0}
            rainbow={false}
            lineWidth={0.5}
            radius={1.9}
            trail={0.45}
            glow={1}
            twinkle={0.1}
          />
        </div>
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <OfflineBanner />
        {children}
      </body>
    </html>
  );
}
