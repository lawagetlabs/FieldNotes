import type { Metadata } from "next";
import { AuthProvider } from "@/lib/auth";
import { Header } from "@/components/header";
import { Footer } from "@/components/layout/footer";
import { canonicalSiteUrl } from "@/lib/server-config";
import "./styles.css";

export const metadata: Metadata = {
  metadataBase: new URL(canonicalSiteUrl),
  title: { default: "FIELDNOTES — Research privately. Publish transparently.", template: "%s — FIELDNOTES" },
  description: "A home for independent reporting. Organize investigations, connect evidence to stories, and publish with transparency.",
  applicationName: "FIELDNOTES"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("fieldnotes-theme");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch{}` }} />
      </head>
      <body>
        <AuthProvider>
          <Header />
          <main>{children}</main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
