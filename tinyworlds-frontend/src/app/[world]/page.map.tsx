import { MapApp } from "@/components/map/map-app";

// A world's page: its map. (The front page's build uses app/page.home.tsx instead; next.config.ts
// picks one of the two kinds, so neither build carries the other's code.)
export default function Page() {
  return <MapApp />;
}
