import "./globals.css";
import { BRAND } from "./brand";

export const metadata = {
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: BRAND, statusBarStyle: "default" },
  title: BRAND,
  description: "Like someone on campus but scared to say it? Pick them in secret. If they picked you too, it's a match. If not, they'll never know.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
