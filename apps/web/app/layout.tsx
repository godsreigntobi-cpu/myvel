import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Myvel — a home for novels",
  description: "A home for stories, readers, and independent writers.",
  verification: {
    google: "eyqqy7DCCvHC7-wsnqfNQFmiLXWNPyPWReixtDTqOYQ",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
