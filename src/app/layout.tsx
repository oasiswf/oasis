import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { Providers } from "@/components/providers";
import { publicEnv } from "@/lib/env";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });
// Editorial serif: auction-house headlines, asset names, large figures.
const serif = Instrument_Serif({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
});

const description =
  "Discover and participate in curated fractional pools for luxury watches, sneakers, bags and collectible real-world assets on Elysium.";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.appUrl),
  title: {
    default: "Oasis — The market for rare assets on Elysium",
    template: "%s | Oasis",
  },
  description,
  applicationName: "Oasis",
  keywords: ["Oasis", "RWA", "fractional ownership", "Elysium", "HYPE", "luxury watches", "collectibles"],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Oasis",
    title: "Oasis — Fractional RWA Pools on Elysium",
    description,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    site: "@oasiselysium",
    creator: "@oasiselysium",
    title: "Oasis — Fractional RWA Pools on Elysium",
    description,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#070807",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${serif.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <Providers>
          <Header />
          <main id="main" className="flex-1">
            {children}
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
