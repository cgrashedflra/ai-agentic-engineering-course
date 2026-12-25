import Hero from "@/components/landing/hero";
import SiteHeader from "@/components/landing/site-header";

export default function Home() {
  return (
    <div className="min-h-full bg-canvas font-sans text-ink">
      <SiteHeader />
      <main>
        <Hero />
      </main>
    </div>
  );
}
