import type { Metadata } from "next";
import { Caveat, Fraunces, Geist, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], weight: ["500", "600", "700"] });
const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });
const hand = Caveat({ variable: "--font-caveat", subsets: ["latin"], weight: ["500", "700"] });

export const metadata: Metadata = {
  title: { default: "Kafé · le comptoir des logs", template: "%s · Kafé" },
  description: "Enregistrer les erreurs, les retrouver, comprendre leur cause. Avant que le café refroidisse.",
};

// Applies the saved theme before paint (no flash).
const themeScript = `try{if(localStorage.getItem("kafe:theme")==="roast")document.documentElement.dataset.theme="roast"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${fraunces.variable} ${geist.variable} ${mono.variable} ${hand.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        {children}
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              background: "var(--c-surface-2)",
              color: "var(--c-text)",
              border: "1px solid var(--c-border)",
              fontFamily: "var(--font-sans)",
            },
          }}
        />
      </body>
    </html>
  );
}
