import type { Metadata, Viewport } from "next";
import { Open_Sans, Titillium_Web } from "next/font/google";
import "./globals.css";

// CWRU brand type is Arizona (licensed). The brand guide names Open Sans as the digital fallback,
// and Titillium was the university typeface before the 2023 refresh. Both are free Google fonts.
const sans = Open_Sans({ weight: ["300", "400", "500", "600", "700", "800"], subsets: ["latin"], variable: "--font-sans" });
const display = Titillium_Web({ weight: ["200", "300", "400", "600", "700", "900"], subsets: ["latin"], variable: "--font-display" });

const title = "CWRU Simulator";
const description = "Walk Case Western Reserve's campus with friends: Case Quad, KSL, Tink, Wade Lagoon and more.";

export const metadata: Metadata = {
  title,
  description,
  metadataBase: new URL("https://www.kalebkim.com"),
  alternates: { canonical: "/cwru" },
  openGraph: { type: "website", url: "https://www.kalebkim.com/cwru", siteName: "Kaleb Kim", title, description },
  twitter: { card: "summary", title, description },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#09143A",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body className="bg-navy text-white antialiased font-sans">{children}</body>
    </html>
  );
}
