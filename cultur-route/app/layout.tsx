import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Noto_Sans_TC, Noto_Serif_TC } from "next/font/google";
import Image from "next/image";
import { GoogleAnalytics } from '@next/third-parties/google';
import { Analytics } from '@vercel/analytics/next';
import { Toaster } from 'sonner';
import "./globals.css";
// import BottomNav from '@/components/BottomNav'; // 暫時隱藏我的路線底部導覽列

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
      "@type": "WebApplication",
      "name": "CultureRoute 臺東藝文",
      "applicationCategory": "EntertainmentApplication",
      "operatingSystem": "Web",
      "description": "臺東藝文活動收集平台，整理展覽、演出、講座與工作坊資訊，不限官方或民間主辦都可免費刊登。",
      "url": SITE_URL,
      "inLanguage": "zh-TW",
      "offers": { "@type": "Offer", "price": "0", "priceCurrency": "TWD" },
      "featureList": ["臺東藝文活動目錄", "依停留日期查找活動", "免費刊登活動", "過往活動存檔"],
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
      "description": "臺東藝文活動收集平台，探索此時此地的文化路徑。",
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
  description: "臺東藝文活動收集平台。整理山線、海線、市區與離島的展覽、演出、講座與工作坊，主辦方可免費刊登活動。",
  keywords: ["臺東藝文活動", "台東展覽", "台東演出", "台東講座", "台東工作坊", "臺東文化活動", "免費刊登活動"],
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
    description: "臺東藝文活動收集平台，主辦方可免費刊登活動。",
    locale: "zh_TW",
    type: "website",
    siteName: "CultureRoute 臺東藝文",
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "CultureRoute 臺東藝文",
    description: "臺東藝文活動收集平台，探索此時此地的文化路徑。",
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
        <Analytics />

        {children}

        {/* <BottomNav /> */}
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
