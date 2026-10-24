import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { BRAND } from "./brand";

const description = "Pick someone in secret. It only matches if they picked you too. If not, nobody ever knows.";

export const metadata = {
  metadataBase: new URL(process.env.APP_URL || "https://getcampuscrush.com"),
  openGraph: { title: BRAND, description, siteName: BRAND, type: "website", images: [{ url: "/og.png", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title: BRAND, description, images: ["/og.png"] },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: BRAND, statusBarStyle: "default" },
  title: BRAND,
  description: "Like someone on campus but scared to say it? Pick them in secret. If they picked you too, it's a match. If not, they'll never know.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
