import { notFound } from "next/navigation";

// Test pages for scripts/jobs-e2e.mjs and scripts/voice-e2e.mjs. The live site does not have them.
export default function Lab({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
