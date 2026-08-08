import { LenisProvider } from '@/components/lens/LenisProvider';
import { Inter, JetBrains_Mono } from "next/font/google";
import './globals.css';
import { Analytics } from '@vercel/analytics/next';
export const metadata = {
  title: 'Markdown Viewer',
  description: 'A focused reading space for technical Markdown documents.',
 icons: {
    icon: '/logo.gif',
 }
}


export const viewport = {
  colorScheme: 'dark',
  themeColor: '#191a19',
}

const inter = Inter({
  subsets:['latin'],
  variable:'--font-sans',
   display: "swap",
})
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable}antialiased bg-background`}
    >
      <body className="min-h-full flex flex-col">
            <LenisProvider>
        {children}
            </LenisProvider>
       <Analytics/>
        </body>
    </html>
  );
}
