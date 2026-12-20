import { Analytics } from "@vercel/analytics/next";
import ClientLayout from "./ClientLayout";
import "./globals.css";

export const metadata = {
  title: "VEX Central",
  description: "The ultimate companion platform for VEX Robotics teams.",
  icons: {
    icon: [
      {
        url: "/vex-central-logo-transparent.png",
        sizes: "any",
      },
    ],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased bg-[#0b132b] text-slate-100 min-h-screen font-sans flex flex-col">
        <ClientLayout>
          {children}
        </ClientLayout>
        <Analytics />
      </body>
    </html>
  );
}