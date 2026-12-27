import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { PlayerProvider } from "./components/player-context";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://atbrizdj.vercel.app";

export const metadata: Metadata = {
  title: {
    default: "Atbriz Vibes - Music, Curated",
    template: "%s | Atbriz Vibes",
  },
  description:
    "Atbriz Vibes — the streaming home for artists. Discover tracks, follow artist pages, stream BPM & key-tagged music, and build beatmatched playlists.",
  keywords: [
    "DJ music library",
    "DJ playlists",
    "beatmatched playlists",
    "BPM key analysis",
    "Camelot wheel",
    "harmonic mixing",
    "DJ tools",
    "music library",
    "Atbriz",
    "DJ software",
    "Uganda DJ",
  ],
  authors: [{ name: "Atbriz" }],
  creator: "Atbriz",
  publisher: "Atbriz",
  category: "music",
  classification: "DJ music library and playlists",
  verification: {
    google: "c261d0559dd1f6cb",
  },
  appleWebApp: {
    capable: true,
    title: "Atbriz Vibes",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  metadataBase: new URL(siteUrl),
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Atbriz Vibes - Music, Curated",
    description: "Atbriz Vibes — music, curated. Vibes, delivered.",
    url: siteUrl,
    siteName: "Atbriz Vibes",
    images: [
      {
        url: "/atbriz-logo.png",
        width: 1200,
        height: 630,
        alt: "Atbriz Vibes Logo",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Atbriz Vibes - Music, Curated",
    description: "Atbriz Vibes — music, curated. Vibes, delivered.",
    images: ["/atbriz-logo.png"],
    creator: "@atbriz",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/atbriz-logo.png",
  },
  manifest: "/manifest.json",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${geistSans.variable} ${geistMono.variable} dark`}
    >
      <body className="h-full overflow-hidden">
        <PlayerProvider>{children}</PlayerProvider>
      </body>
    </html>
  );
}
