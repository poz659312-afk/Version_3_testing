import type { Metadata } from "next";
import { Suspense } from "react";
import { Inter, Roboto_Mono, Rubik, Outfit, Rock_Salt, Cairo, Noto_Sans_Arabic } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import "katex/dist/katex.min.css";
import "highlight.js/styles/atom-one-dark.css";
import { ToastProvider } from "@/components/ToastProvider";
import { ThemeProvider } from "@/components/theme-provider";
import { ColorThemeProvider } from "@/components/color-theme-provider";
import Navigation from "@/components/navigation";
import GoogleTagManager from "@/components/GoogleTagManager";
import { Toaster } from "@/components/ui/sonner";
import { MaintenanceGuard } from "@/components/MaintenanceGuard";
// [PERF] SmoothScrollProvider and NotificationProvider are now lazy-loaded
// to prevent Lenis (~20kB) and Supabase (~25kB) from polluting the shared chunk
import dynamic from "next/dynamic";

const SmoothScrollProvider = dynamic(
  () => import("@/components/SmoothScrollProvider"),
  { ssr: false }
);

const LazyNotificationProvider = dynamic(
  () => import("@/components/LazyNotificationProvider"),
  { ssr: false }
);

const Cursor = dynamic(
  () => import("@/components/visual-effects/cursor"),
  { ssr: false }
);

const MarlineOnboardingTour = dynamic(
  () => import("@/components/onboarding/MarlineOnboardingTour"),
  { ssr: false }
);

// Inter as Geist Sans replacement
const geistSans = Inter({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

// Roboto Mono as Geist Mono replacement
const geistMono = Roboto_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

// Rubik font
const rubik = Rubik({
  subsets: ["latin", "arabic"],
  variable: "--font-rubik",
  weight: "variable",
  display: "swap"
});

// Outfit for headers
const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

const cairo = Cairo({
  subsets: ["latin", "arabic"],
  variable: "--font-cairo",
  display: "swap",
});

const notoSansArabic = Noto_Sans_Arabic({
  subsets: ["arabic"],
  variable: "--font-noto-arabic",
  display: "swap",
});

const rockSalt = Rock_Salt({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-rock-salt"
});

export const metadata: Metadata = {
  title: "Chameleon",
  description:
    "Master your future skills with Chameleon, the ultimate platform for learning and growth With a focus on technology, design, and innovation.",
  icons: {
    icon: [
      {
        url: "/images/chameleon-icon-rounded.svg",
        type: "image/svg+xml",
        sizes: "any",
      },
    ],
    shortcut: "/images/chameleon-icon-rounded.svg",
    // iOS applies its own corner mask to apple-touch icons and does not
    // use SVG there, so keep the square raster for that slot.
    apple: "/images/1212.jpg",
  },
  other: {
    "google-adsense-account": "ca-pub-5932974277970825",
  },
};

// Ads toggle: Set to false to disable all ads across the site
const ENABLE_ADS = false;

// Cache toggle: Set to true to force a refresh for all users by disabling browser caching
const DISABLE_CACHE = false;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://lottie.host" />
        {DISABLE_CACHE && (
          <>
            <meta httpEquiv="Cache-Control" content="no-cache, no-store, must-revalidate" />
            <meta httpEquiv="Pragma" content="no-cache" />
            <meta httpEquiv="Expires" content="0" />
          </>
        )}
        {ENABLE_ADS && (
          <Script
            async
            strategy="lazyOnload"
            src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5932974277970825"
            crossOrigin="anonymous"
          />
        )}
      </head>

      <body
        className={`${geistSans.variable} ${geistMono.variable} ${rubik.variable} ${outfit.variable} ${cairo.variable} ${notoSansArabic.variable} ${rockSalt.variable} antialiased font-sans ${!ENABLE_ADS ? "hide-all-ads" : ""
          }`}
      >
        <Suspense fallback={null}>
          <GoogleTagManager />
        </Suspense>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <ColorThemeProvider defaultTheme="default">
            <LazyNotificationProvider>
              <ToastProvider>
                <SmoothScrollProvider>
                  <MaintenanceGuard>
                    <Navigation />
                    <MarlineOnboardingTour />
                    <Cursor />
                    {children}
                    <Toaster />
                  </MaintenanceGuard>
                </SmoothScrollProvider>
              </ToastProvider>
            </LazyNotificationProvider>
          </ColorThemeProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
