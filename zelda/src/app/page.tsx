import { MoonApp } from "./moon-app";
import { App } from "./ui-app";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { moon } = await searchParams;
  return moon === "1" ? <MoonApp /> : <App />;
}
