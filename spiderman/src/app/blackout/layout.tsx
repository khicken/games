import type { Metadata, Viewport } from "next";

const title = "Wakelight (prototype)";
const description = "The city goes dark. Swing, let go on gold, and light it again.";

export const metadata: Metadata = {
  title,
  description,
  // Without these a shared link shows the old game's name and words.
  openGraph: { title, description },
  twitter: { card: "summary", title, description },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: "cover" };

export default function BlackoutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
