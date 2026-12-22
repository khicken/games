import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.kalebkim.com"),
  title: "Among Us: Shady Bird",
  description: "Ten pigeons, one cuckoo. A quick 3D game of lies for you and your friends.",
  alternates: { canonical: "/among-us" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, viewportFit: "cover", themeColor: "#1c2033" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
