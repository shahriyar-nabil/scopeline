import "@fontsource-variable/instrument-sans";
import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Scopeline", template: "%s | Scopeline" },
  description: "Leads, proposals, projects and invoices for software teams.",
};

// Runs before first paint so the saved theme and sidebar state don't flash.
const themeScript = `try{document.documentElement.dataset.theme=localStorage.getItem("theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.nav=localStorage.getItem("nav")||"open"}catch{}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>{children}</body>
    </html>
  );
}
