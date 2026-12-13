import { Link } from "wouter";
import { Shell } from "@/components/shell";

export default function NotFound() {
  return (
    <Shell>
      <section className="pt-16">
        <h1 className="font-serif text-[32px] leading-tight">
          Page not found.
        </h1>
        <p className="mt-3 text-[15px] text-[#5E574B]">
          The page you asked for is not here.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center rounded-[22px] bg-[#23201B] px-5 text-[14px] font-semibold text-[#FFFDF8] no-underline"
        >
          Back to available sūrahs
        </Link>
      </section>
    </Shell>
  );
}
