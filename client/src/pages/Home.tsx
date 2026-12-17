import { useRef } from "react";
import Navbar from "../components/Home/Navbar";
import Hero from "../components/Home/Hero";
import Features from "../components/Home/Features";
import HowItWorks from "../components/Home/HowItWorks";
import Pricing from "../components/Home/Pricing";
import CTA from "../components/Home/CTA";
import Footer from "../components/Home/Footer";
import { useLandingPointer } from "../hooks/useLandingPointer";

export default function Landing() {
    const root = useRef<HTMLDivElement>(null);
    useLandingPointer(root);

    return (
        // `isolate` keeps the glow (z-index -1) above this white background but
        // under every section's content: it only shows in the empty space.
        <div ref={root} className="relative isolate min-h-screen bg-white text-slate-900 font-sans">
            <div className="cursor-glow" aria-hidden />
            <Navbar />
            <Hero />
            <Features />
            <HowItWorks />
            <Pricing />
            <CTA />
            <Footer />
        </div>
    );
}
