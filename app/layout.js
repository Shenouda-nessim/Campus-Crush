import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { Instrument_Sans, Instrument_Serif } from "next/font/google";
import { BRAND, TAGLINE } from "./brand";

const display = Instrument_Serif({ subsets: ["latin"], weight: "400", variable: "--font-display", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });

const description = "Secretly pick someone at your school. If they pick you back, you both find out. If not, nobody ever knows.";

export const metadata = {
  metadataBase: new URL(process.env.APP_URL || "https://getcampuscrush.com"),
  openGraph: { title: `${BRAND}. ${TAGLINE}`, description, siteName: BRAND, type: "website", images: [{ url: "/og.png", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title: `${BRAND}. ${TAGLINE}`, description, images: ["/og.png"] },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: BRAND, statusBarStyle: "default" },
  title: `${BRAND}. ${TAGLINE}`,
  description,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
