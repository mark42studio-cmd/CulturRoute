import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Noto_Sans_TC, Noto_Serif_TC } from "next/font/google";
import Image from "next/image";
import { GoogleAnalytics } from '@next/third-parties/google';
import { Toaster } from 'sonner';
import "./globals.css";
import ItinerarySidebar from '@/components/ItinerarySidebar';
import BottomNav from '@/components/BottomNav';

const notoSansTC = Noto_Sans_TC({
  variable: "--font-noto-sans-tc",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});

const notoSerifTC = Noto_Serif_TC({
  variable: "--font-noto-serif-tc",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://cultureroute.vercel.app';

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      "name": "CultureRoute 臺東藝文導覽系統",
      "applicationCategory": ["TravelApplication", "GuideApplication"],
      "operatingSystem": "Web, iOS",
      "description": "專為臺東設計的 AI 藝文行程導覽平台，提供山線、海線及市區的一站式行程規劃。聚合台東在地藝文活動、節慶展覽與隱藏景點，探索太平洋藝術廊道。",
      "url": SITE_URL,
      "inLanguage": "zh-TW",
      "offers": { "@type": "Offer", "price": "0", "priceCurrency": "TWD" },
      "featureList": ["台東藝文活動聚合", "多日行程規劃", "互動地圖視覺化", "AI 資料清洗"],
      "author": {
        "@type": "Organization",
        "name": "一圈工作室 One Circle Studio",
        "email": "mark42studio@gmail.com",
      },
    },
    {
      "@type": "WebSite",
      "name": "CultureRoute 臺東藝文",
      "url": SITE_URL,
      "description": "台東藝文行程 AI 規劃平台，探索此時此地的文化路徑。",
      "inLanguage": "zh-TW",
      "publisher": {
        "@type": "Organization",
        "name": "一圈工作室 One Circle Studio",
      },
    },
  ],
};

export const metadata: Metadata = {
  title: {
    default: "CultureRoute 臺東藝文｜探索此時此地的文化路徑",
    template: "%s｜CultureRoute 臺東藝文",
  },
  description: "台東藝文行程 AI 規劃平台。聚合台東在地藝文活動、台東隱藏景點與太平洋藝術廊道路線，一站式台東 AI 行程規劃，探索山線、海線與市區文化節點。",
  keywords: ["台東藝文行程", "台東 AI 規劃", "台東隱藏景點", "太平洋藝術廊道", "台東旅遊", "臺東文化活動", "台東行程規劃", "台東展覽"],
  manifest: "/manifest.json",
  metadataBase: new URL(SITE_URL),
  icons: {
    icon: "/icon.png",
    apple: "/apple-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "CultureRoute",
  },
  openGraph: {
    title: "CultureRoute 臺東藝文｜探索此時此地的文化路徑",
    description: "台東藝文行程 AI 規劃平台。聚合藝文活動、隱藏景點與太平洋藝術廊道路線。",
    locale: "zh_TW",
    type: "website",
    siteName: "CultureRoute 臺東藝文",
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "CultureRoute 臺東藝文",
    description: "台東藝文行程 AI 規劃平台，探索此時此地的文化路徑。",
  },
  other: {
    "agd-partner-manual-verification": "",
  },
};

export const viewport: Viewport = {
  themeColor: "#FAF8F4",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-TW" className={`${notoSansTC.variable} ${jetbrainsMono.variable} ${notoSerifTC.variable} h-full antialiased w-full max-w-full overflow-x-hidden`}>
      <body className="w-full max-w-full min-h-full flex flex-col overflow-x-hidden bg-[#FAF8F4] text-[#1E1D1A]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <GoogleAnalytics gaId="G-09SQ3LJ9GM" />

        {/* 🌟 把側邊欄元件放在這裡，children 的上面 */}
        <ItinerarySidebar />
        {/* <ClientUIWrapper /> */}{/* [ISOLATION TEST] */}

        {children}

        <BottomNav />
        <Toaster
          position="top-center"
          toastOptions={{
            classNames: {
              toast: 'group !bg-stone-900 !text-white !border-none !shadow-2xl !rounded-2xl !px-4 !py-3',
              title: '!text-white !font-medium !text-sm',
              description: '!text-stone-400 !text-xs',
              icon: '!text-stone-300 [&>svg]:!text-stone-300 [&>svg]:!fill-stone-300',
            },
          }}
        />

        <footer className="mt-auto py-6 mb-16 md:mb-0 flex items-center justify-center gap-2 text-xs text-gray-500">
          <Image src="/icon.png" alt="一圈工作室" width={24} height={24} className="opacity-70" />
          一圈工作室 | mark42studio@gmail.com
        </footer>
      </body>
    </html>
  );
}
