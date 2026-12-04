import type { Metadata, Viewport } from "next";
import { Open_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";

// CWRU brand type (2023 identity) is ABC Arizona: Arizona Text (serif, regular weight) for headlines and Arizona Sans
// for body and labels. Both are licensed, so we use free look-alikes: Source Serif 4 for Arizona Text, and Open Sans,
// which the brand guide itself names as the digital fallback for Arizona Sans (case.edu/brand/visual-identity/fonts).
const sans = Open_Sans({ weight: ["300", "400", "500", "600", "700", "800"], subsets: ["latin"], variable: "--font-sans" });
const display = Source_Serif_4({ weight: ["300", "400", "500", "600", "700"], subsets: ["latin"], variable: "--font-display" });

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
