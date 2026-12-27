import "./globals.css";

// Each document needs the current request's CSP nonce on Next.js scripts.
export const dynamic = "force-dynamic";

export const metadata = {
  title: {
    default: "FreightBrokerCMR — Carrier Vetting Control Tower",
    template: "%s · FreightBrokerCMR",
  },
  description:
    "Evidence-driven freight brokerage. Deterministic four-state carrier vetting with itemized, auditable proof for every dispatch decision.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className="h-full antialiased font-sans"
    >
      <body className="min-h-full flex flex-col bg-ink-950 text-mist-100">
        {children}
      </body>
    </html>
  );
}
