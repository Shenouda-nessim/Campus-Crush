import { BRAND } from "./brand";

// Lets the site be added to a phone's home screen (needed for notifications on iPhone).
export default function manifest() {
  return {
    name: BRAND,
    short_name: BRAND,
    description: "Pick your crush in secret. It only matches if they picked you too.",
    start_url: "/pick",
    display: "standalone",
    background_color: "#f5f1ef",
    theme_color: "#be123c",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
