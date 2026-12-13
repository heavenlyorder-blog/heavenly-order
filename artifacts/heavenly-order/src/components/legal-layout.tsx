import { useEffect, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "wouter";
import { Shell } from "@/components/shell";

interface LegalPageLayoutProps {
  documentTitle: string;
  title: string;
  effectiveDate: string;
  intro: ReactNode;
  children: ReactNode;
}

export function LegalPageLayout({
  documentTitle,
  title,
  effectiveDate,
  intro,
  children,
}: LegalPageLayoutProps) {
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `${documentTitle} — Heavenly Order`;
    return () => {
      document.title = "Heavenly Order";
    };
  }, [documentTitle]);

  return (
    <Shell>
      <article className="rise pt-8 pb-6">
        <Link
          href="/"
          data-testid="link-back-home"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-medium text-[#5E574B] transition-colors hover:text-[#23201B]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Heavenly Order
        </Link>

        <header className="mt-4 border-b border-[#E4DCCB] pb-7">
          <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#2B6468]">
            Legal
          </p>
          <h1 className="mt-3 font-serif text-[32px] leading-[1.14] tracking-tight text-[#23201B] sm:text-[40px]">
            {title}
          </h1>
          <p className="mt-3 text-[13px] text-[#5E574B]">
            Effective date: {effectiveDate}
          </p>
          <div className="mt-5 font-serif text-[18px] leading-relaxed text-[#464037]">
            {intro}
          </div>
        </header>

        <div className="mt-8 space-y-10 text-[15.5px] leading-[1.75] text-[#23201B]">
          {children}
        </div>
      </article>
    </Shell>
  );
}

export function LegalSection({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <h2 className="font-serif text-[23px] leading-snug tracking-tight text-[#23201B]">
        {heading}
      </h2>
      {children}
    </section>
  );
}
