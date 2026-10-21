import "./globals.css";
import { BRAND } from "./brand";

export const metadata = {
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
