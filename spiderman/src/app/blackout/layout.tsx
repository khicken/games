import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Wakelight (prototype)",
  description: "The city goes dark. Swing, let go on gold, and light it again.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: "cover" };

export default function BlackoutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
