import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Hanken_Grotesk } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import AppLayoutWrapper from "@/components/layout/AppLayoutWrapper";
import CommandCenter from "@/components/layout/CommandCenter";
import WorkTimeTracker from "@/components/layout/WorkTimeTracker";
import NotInScreenWindow from "@/components/timer/NotInScreenWindow";
import GlobalToaster from "@/components/ui/GlobalToaster";
import { getCurrentUser } from "@/app/actions/authActions";
import ChatWidget from "@/components/ui/ChatWidget";

// Primary UI and headings font
const sans = Hanken_Grotesk({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

// Client-facing pages, see .public-page in globals.css
const publicSans = Geist({
  variable: "--font-public",
  subsets: ["latin"],
  display: "swap",
});

// Monospace font - Geist Mono (code, IDs, precision numbers, KPI tickers)
const geistMono = Geist_Mono({
  variable: "--tabular-nums",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL('https://injaazh.com'),
  title: "Injaazh Global - ERP & Business OS",
  description: "Enterprise Resource Planning and Business Operations OS for Injaazh Global",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
      'max-video-preview': -1,
      'max-image-preview': 'none',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: { url: "/icon.png", type: "image/png", sizes: "512x512" },
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const dynamic = 'force-dynamic';

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const res = await getCurrentUser();
  const initialUser = res.success ? res.data : null;
  return (
    <html
      lang="en"
      className={`${sans.variable} ${publicSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full overflow-x-hidden relative font-sans antialiased transition-colors duration-500 selection:bg-brand selection:text-white" suppressHydrationWarning>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {/* Custom Electron Title Bar */}
          <div 
            id="electron-titlebar"
            className="hidden fixed top-0 left-0 right-0 h-[35px] z-[9999] bg-[#07080b]/80 backdrop-blur-md border-b border-white/5 items-center justify-center transition-all duration-300" 
          >
            <span className="text-xs font-heading font-semibold text-secondary tracking-wider">Injaazh ERP OS</span>
          </div>
          <AppLayoutWrapper initialUser={initialUser}>
            {children}
            {initialUser && (
              <NotInScreenWindow>
                <CommandCenter />
                <WorkTimeTracker />
                <ChatWidget />
              </NotInScreenWindow>
            )}
          </AppLayoutWrapper>
          <GlobalToaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
