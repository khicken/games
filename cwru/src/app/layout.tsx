import type { Metadata, Viewport } from "next";
import { Cabin, Newsreader, Rokkitt } from "next/font/google";
import "./globals.css";

// CWRU's brand type is ABC Arizona (case.edu/brand/visual-identity/fonts): Arizona Sans on screen, Arizona Text for
// headlines. Both are licensed, so these are the closest free matches, compared side by side with the brand page:
// Cabin for Arizona Sans and Newsreader for Arizona Text. Rokkitt is the slab on the banners in Veale.
const ui = Cabin({ subsets: ["latin"], variable: "--f-ui" });
const head = Newsreader({ subsets: ["latin"], axes: ["opsz"], variable: "--f-head" });
const block = Rokkitt({ subsets: ["latin"], variable: "--f-block" });

const title = "CWRU Simulator";
const description = "Walk Case Western Reserve's campus with friends: Freiberger Field, KSL, Tink, Case Quad, Wade Lagoon and more.";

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
    <html lang="en" className={`${ui.variable} ${head.variable} ${block.variable}`}>
      <body className="bg-navy text-white antialiased font-sans">{children}</body>
    </html>
  );
}
