import "./globals.css";

export const metadata = {
  title: "LUMATCH",
  description: "LUMATCH: pick one person each week. They only know if they picked you too.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased md:flex md:items-center md:justify-center md:bg-neutral-900">
        {/* On desktop, show the app inside a phone-sized frame */}
        <div className="relative md:h-[min(844px,96vh)] md:w-[390px] md:overflow-y-auto no-scrollbar md:rounded-[2.5rem] md:border-[10px] md:border-black md:shadow-2xl md:shadow-black">
          {children}
        </div>
      </body>
    </html>
  );
}
