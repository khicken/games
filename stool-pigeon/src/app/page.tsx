"use client";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import type { Hello } from "../shared/contracts";
import { cleanCode, makeCode } from "../net/code";
import { prewarm } from "../net/link";
import { loadMe, Menu } from "../ui/menu";
import type { GameProps } from "../game/game";
import type { Me } from "../ui/props";

const loadGame = () => import("../game/game");
const setRoom = (code: string | null) => history.replaceState(null, "", code ? `${location.pathname}?room=${code}` : location.pathname);

export default function Page() {
  const [Game, setGame] = useState<ComponentType<GameProps> | null>(null);
  const [hello, setHello] = useState<(Hello & { practice: boolean }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  const enter = useCallback((code: string, create: boolean, me: Me, practice = false) => {
    setError(null);
    if (!loaded.current) load();
    if (!practice) setRoom(code);
    setHello({ code, create, name: me.name, look: me.look, practice });
  }, []);

  const load = useCallback(() => {
    loadGame().then((m) => { setGame(() => m.Game); m.preload(); loaded.current = true; })
      .catch(() => { setHello(null); setError("The game did not load. Check your connection and try again."); });
  }, []);

  useEffect(() => {
    prewarm();
    load();
    // A reload in a room goes straight back into it.
    const code = cleanCode(new URLSearchParams(location.search).get("room") ?? "");
    let known = false;
    try { known = !!code && !!sessionStorage.getItem(`stool-pigeon:${code}`); } catch {}
    const me = loadMe();
    if (known && me) enter(code, false, { ...me, name: me.name || "Bird" });
  }, [enter, load]);

  if (hello && Game)
    return <Game hello={hello} practice={hello.practice} onExit={(why) => { setRoom(null); setHello(null); setError(why); }} />;
  return <Menu error={error} onCreate={(me) => enter(makeCode(), true, me)} onJoin={(code, me) => enter(code, false, me)} onPractice={(me) => enter("PRACTICE", true, me, true)} />;
}
