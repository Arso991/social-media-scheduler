import type { ReactNode } from "react";
import Navbar from "../../components/Home/Navbar";
import Footer from "../../components/Home/Footer";
import { LEGAL } from "../../config/brand";

// Shared frame of the legal pages: site header and footer around a readable
// column of text.
export default function LegalLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <Navbar />
      <main lang="fr" className="max-w-3xl mx-auto px-5 sm:px-8 py-16 text-slate-700">
        <h1 className="text-3xl font-serif text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-400">
          Dernière mise à jour : {LEGAL.lastUpdated}
        </p>
        <div className="mt-10 space-y-10 leading-relaxed">{children}</div>
      </main>
      <Footer />
    </>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl text-slate-900">{title}</h2>
      {children}
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc pl-6 space-y-1.5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
