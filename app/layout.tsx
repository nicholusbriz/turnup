import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
    default: "Atbriz DJ - Music, Curated",
    template: "%s | Atbriz DJ",
  },
  description:
    "Atbriz DJ — professional DJ music library and playlists. Upload tracks, analyze BPM and key, build beatmatched sets, and discover curated DJ playlists. Vibes, delivered.",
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
    title: "Atbriz DJ",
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
    title: "Atbriz DJ - Music, Curated",
    description: "Atbriz FOMO Vibes — music, curated. Vibes, delivered.",
    url: siteUrl,
    siteName: "Atbriz DJ",
    images: [
      {
        url: "/atbriz-logo.png",
        width: 1200,
        height: 630,
        alt: "Atbriz DJ Logo",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Atbriz DJ - Music, Curated",
    description: "Atbriz FOMO Vibes — music, curated. Vibes, delivered.",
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
      <body className="h-full overflow-hidden">{children}</body>
    </html>
  );
}
