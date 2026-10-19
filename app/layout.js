import "./globals.css";

export const metadata = {
  title: "LUMATCH",
  description: "LUMATCH: pick one person each week. They only know if they picked you too.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
