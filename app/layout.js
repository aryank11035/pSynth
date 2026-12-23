import "./globals.css";

export const metadata = {
  title: "pSynth",
  description: "Minimal Next.js sound generator",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
