import type { Metadata, Viewport } from "next";
import { Caveat, Geist, Newsreader } from "next/font/google";
import { AuthProvider } from "@/components/AuthProvider";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
});
const caveat = Caveat({ subsets: ["latin"], weight: ["600"], variable: "--font-caveat" });

export const metadata: Metadata = {
  title: "BriefReady: know what you're agreeing to before you quote",
  description:
    "Paste a client's message. BriefReady shows what is confirmed, unclear and missing, and drafts the questions to send back. It never guesses.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4efe4",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full antialiased ${geist.variable} ${newsreader.variable} ${caveat.variable}`}>
      <body className="min-h-full bg-paper text-ink">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
