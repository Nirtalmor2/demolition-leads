import type { Metadata, Viewport } from "next";
import { Heebo } from "next/font/google";
import "./globals.css";

const heebo = Heebo({
  variable: "--font-heebo",
  subsets: ["hebrew", "latin"],
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "BNZ Demolition",
  description: "מערכת לידים להריסות + CRM. כל הארץ, ממקורות פתוחים.",
  // "הוספה למסך הבית" באייפון: נפתח כאפליקציה, שורת הסטטוס שקופה מעל הרקע הכהה
  appleWebApp: {
    capable: true,
    title: "לידים להריסות",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
  // תצוגה מקדימה בשיתוף קישור (וואטסאפ וכו'): הלוגו של נירו במקום הפאביקון.
  // התמונה ב-public, מחוץ לשער הכניסה (proxy.ts), כדי שהסורקים יוכלו להביא אותה.
  // שם קובץ חדש לכל החלפת תמונה — וואטסאפ שומר תמונות לפי כתובת.
  metadataBase: new URL("https://demolition-leads.vercel.app"),
  openGraph: {
    title: "מערכת לידים - CRM",
    description: "נירו",
    url: "/",
    siteName: "נירו",
    locale: "he_IL",
    type: "website",
    images: [{ url: "/og-niro.png", width: 1200, height: 630, alt: "נירו" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "מערכת לידים - CRM",
    description: "נירו",
    images: ["/og-niro.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // מסך מלא עד הקצוות (notch / Dynamic Island / סרגל מחוות) — הריווח מגיע מ-env(safe-area-inset-*)
  viewportFit: "cover",
  // אנדרואיד: המקלדת מקטינה את ה-layout, כך ששדות במגירה לא מוסתרים מאחוריה
  interactiveWidget: "resizes-content",
  themeColor: "#0f1117",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="he" dir="rtl" className={`dark ${heebo.variable} h-full`}>
      <body className="min-h-full antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:right-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-[var(--dashboard-accent)] focus:px-4 focus:py-2 focus:text-sm focus:text-white"
        >
          דילוג לתוכן הראשי
        </a>
        {children}
      </body>
    </html>
  );
}
