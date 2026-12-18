import type { Metadata, Viewport } from "next";
import { InstallPermitGate } from "@/components/safety/InstallPermitGate";
import { RegisterSw } from "@/components/pwa/RegisterSw";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://canhelm.com"),
  title: { default: "CanHelm", template: "%s · CanHelm" },
  description: "Tablet diagnostic workbench for passenger vehicles, electric vehicles, and heavy-duty trucks.",
  applicationName: "CanHelm",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "CanHelm", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#0c1014",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <RegisterSw />
        <InstallPermitGate />
        {children}
      </body>
    </html>
  );
}
