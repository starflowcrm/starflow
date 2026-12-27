import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ImpersonationBanner } from "@/components/ImpersonationBanner";
import { ServiceWorker } from "@/components/ServiceWorker";
import { Toaster } from "@/components/ui/toaster";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display" });

const description =
  "One inbox for all your Telegram fan chats, with a media vault, locked media paid in Stars and logins for your chatters. For chatting agencies and solo creators.";

// iPhone launch screens: width, height, pixel ratio
const SPLASH = [
  [440, 956, 3], [430, 932, 3], [402, 874, 3], [393, 852, 3],
  [390, 844, 3], [375, 812, 3], [414, 896, 2], [375, 667, 2],
];

export const metadata: Metadata = {
  metadataBase: new URL("https://starflowcrm.io"),
  title: { default: "Starflow: Telegram inbox for agencies and creators", template: "%s | Starflow" },
  description,
  applicationName: "Starflow",
  openGraph: { type: "website", siteName: "Starflow", url: "/", title: "Starflow", description },
  twitter: { card: "summary_large_image", title: "Starflow", description },
  appleWebApp: {
    capable: true,
    title: "Starflow",
    statusBarStyle: "black-translucent",
    startupImage: SPLASH.map(([w, h, ratio]) => ({
      url: `/icons/splash-${w * ratio}x${h * ratio}.png`,
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
    })),
  },
  other: { "apple-mobile-web-app-capable": "yes" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: process.env.BRAND_INDIGO,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${bricolage.variable}`}>
      <body className="min-h-app antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          storageKey="starflow-theme"
        >
          {children}
          <ImpersonationBanner />
          <Toaster />
        </ThemeProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
