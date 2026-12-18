import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CanHelm",
    short_name: "CanHelm",
    description: "Tablet diagnostic workbench for passenger vehicles, electric vehicles, and heavy-duty trucks.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0c1014",
    theme_color: "#0c1014",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
