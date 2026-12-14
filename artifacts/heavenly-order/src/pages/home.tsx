import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { useListSurahs } from "@workspace/api-client-react";
import { Shell } from "@/components/shell";
import { getSurahMeta } from "@/lib/surah-names";

export default function Home() {
  const { data, isLoading, isError, refetch } = useListSurahs();
  return (
    <Shell>
      <section className="relative rise pt-14 pb-10">
        <img
          src="/logo-rosette.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute -left-8 top-0 h-[340px] w-[340px] object-contain opacity-85 sm:h-[420px] sm:w-[420px]"
        />
        <div className="relative z-10">
          <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#2B6468]">
            Structure in the Quran
          </p>
          <h1 className="mt-4 font-serif text-[40px] leading-[1.08] tracking-tight sm:text-[52px]">
            Why does a <em>sūrah</em> start and end the way it does?
          </h1>
          <p className="mt-5 max-w-xl font-serif text-[19px] leading-relaxed text-[#5E574B]">
            Across the Quran, ideas return in a deliberate order. A passage at
            the opening of a <em>sūrah</em> is answered at its close, and themes
            repeat a few <em>āyāt</em> apart. These patterns are known as ring,
            mirror and parallel structures.
          </p>
          <p className="mt-4 max-w-xl font-serif text-[19px] leading-relaxed text-[#5E574B]">
            Heavenly Order lays out these structures one <em>sūrah</em> at a
            time. Choose a <em>sūrah</em> to see its shape, read it in order,
            and open the connections between each pair of sections.
          </p>
          <p className="mt-5 max-w-xl font-serif text-[15px] leading-relaxed text-[#70685B]">
            The Quran’s order is often called disjointed or random. These pages
            show what is there instead.
          </p>
          <div className="mt-8 flex gap-1.5" aria-hidden>
            {["#2B6468", "#8A6420", "#6E4A73", "#33598C", "#97462F", "#4E6B2F"].map(
              (c) => (
                <span
                  key={c}
                  className="h-1.5 w-8 rounded-full"
                  style={{ background: c }}
                />
              ),
            )}
          </div>
        </div>
      </section>

      <section className="rise" style={{ animationDelay: "120ms" }}>
        <h2 className="mb-3 text-[13px] font-medium uppercase tracking-[0.14em] text-[#5E574B]">
          Available <em>sūrahs</em>
        </h2>
        {isLoading && (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skel h-[84px]" />
            ))}
          </div>
        )}
        {isError && (
          <div className="rounded-xl border border-[#E4DCCB] bg-[#FFFDF8] p-6">
            <p className="font-serif text-lg">
              The list of sūrahs could not be loaded.
            </p>
            <button
              onClick={() => refetch()}
              data-testid="button-retry"
              className="mt-4 min-h-[44px] rounded-lg bg-[#23201B] px-5 text-sm font-medium text-[#FFFDF8]"
            >
              Try again
            </button>
          </div>
        )}
        {data && data.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#E4DCCB] bg-[#FFFDF8] p-8 text-center">
            <p className="font-serif text-lg">No sūrahs are ready yet.</p>
            <p className="mt-1 text-sm text-[#5E574B]">
              Structures are added one at a time. Check back soon.
            </p>
          </div>
        )}
        {data && data.length > 0 && (
          <ul className="space-y-3">
            {data.map((s) => (
              <li key={s.surah}>
                <Link
                  href={`/${s.surah}`}
                  data-testid={`link-surah-${s.surah}`}
                  className="group flex min-h-[44px] items-center gap-4 rounded-xl border border-[#E4DCCB] bg-[#FFFDF8] px-4 py-4 transition-colors hover:border-[#CFC3AA]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E4DCCB] text-sm font-medium tabular-nums text-[#5E574B]">
                    {s.surah}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-serif text-[20px] leading-tight">
                      {getSurahMeta(s.surah)?.name ?? s.name}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-[#5E574B]">
                      {s.englishName} · {s.ayahCount} āyāt · {s.revelation}
                    </span>
                  </span>
                  <span
                    dir="rtl"
                    lang="ar"
                    className="font-arabic text-[24px] text-[#23201B]"
                  >
                    {s.arabicName}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#5E574B] transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Shell>
  );
}
