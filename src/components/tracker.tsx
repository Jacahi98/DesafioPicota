"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { routeChanged } from "@/lib/track";

// Analítica propia (anónima, sin cookies): ver src/lib/track.ts. No pinta nada.
export function Tracker() {
  const pathname = usePathname();
  useEffect(() => {
    routeChanged(pathname);
  }, [pathname]);
  return null;
}
