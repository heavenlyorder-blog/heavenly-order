import { LegalPageLayout, LegalSection } from "@/components/legal-layout";

const HANDLED_DATA_ROWS = [
  {
    information:
      "Reading settings: text size, light or dark, Arabic or translation, whether you dismissed the first-time tip",
    when: "Always",
    where: "Only in your browser, on your device",
    why: "So the site looks the way you left it",
  },
  {
    information:
      "Your Quran Foundation account ID, and your name if Quran Foundation shares it",
    when: "When you sign in",
    where:
      "A secure sign-in cookie in your browser, and the site's server while you are signed in",
    why: "To keep you signed in and show that you are",
  },
  {
    information: "Sign-in tokens from Quran Foundation",
    when: "When you sign in",
    where: "The site's server, encrypted",
    why: "To save and read your bookmarks on your behalf",
  },
  {
    information: "Bookmarks",
    when: "When you bookmark an āyah",
    where: "Your Quran.com account, held by Quran Foundation",
    why: "So your bookmarks follow you across Quran.com and other connected apps",
  },
  {
    information: "Search terms",
    when: "When you search",
    where:
      "Sent to Quran Foundation to find results; not linked to you and not stored by the site",
    why: "To find matching āyāt in the Quran",
  },
  {
    information:
      "Technical logs: IP address, browser type, pages requested, errors",
    when: "Every visit",
    where: "The hosting provider, for up to 30 days",
    why: "To keep the site running and secure",
  },
] as const;

export default function PrivacyPage() {
  return (
    <LegalPageLayout
      documentTitle="Privacy Policy"
      title="Heavenly Order: Privacy Policy"
      effectiveDate="December 8, 2026"
      intro={
        <p>
          This policy explains what information Heavenly Order
          (heavenlyorder.app, &ldquo;the site&rdquo;) handles and why. The site
          is run by Munir Eltal, author of the book <em>Heavenly Order</em>{" "}
          (&ldquo;I&rdquo;, &ldquo;me&rdquo;).
        </p>
      }
    >
      <LegalSection heading="In short">
        <ul className="list-disc space-y-2.5 pl-5 marker:text-[#2B6468]">
          <li>
            You can read the whole site without signing in. If you do not sign
            in, I collect nothing that identifies you.
          </li>
          <li>
            If you sign in with your Quran.com account, the site can save
            bookmarks to that account. Your bookmarks are stored by Quran
            Foundation, not by me.
          </li>
          <li>
            I do not sell your information, show ads, build advertising
            profiles, or use your information to train AI models.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="Scope">
        <p>
          This policy covers heavenlyorder.app only. The site uses the Quran
          Foundation APIs for the Quran text, translations, recitations, search
          and sign-in. Quran Foundation runs Quran.com and QuranReflect. Heavenly
          Order is an independent site and is not an official Quran Foundation
          application. Your Quran.com account itself is covered by Quran
          Foundation&rsquo;s own privacy policy.
        </p>
      </LegalSection>

      <LegalSection heading="What the site handles">
        {/* Mobile card layout for narrow viewports */}
        <div className="space-y-3 sm:hidden">
          {HANDLED_DATA_ROWS.map((row) => (
            <div
              key={row.information}
              className="rounded-xl border border-[#E4DCCB] bg-[#FFFDF8] p-4 text-[14px] leading-relaxed"
            >
              <p className="font-medium text-[#23201B]">{row.information}</p>
              <dl className="mt-3 space-y-2 border-t border-[#EFE8DA] pt-3 text-[13.5px]">
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5E574B]">
                    When
                  </dt>
                  <dd className="mt-0.5 text-[#23201B]">{row.when}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5E574B]">
                    Where it is kept
                  </dt>
                  <dd className="mt-0.5 text-[#23201B]">{row.where}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5E574B]">
                    Why
                  </dt>
                  <dd className="mt-0.5 text-[#23201B]">{row.why}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>

        {/* Desktop table layout */}
        <div className="hidden overflow-x-auto rounded-xl border border-[#E4DCCB] bg-[#FFFDF8] sm:block">
          <table className="w-full border-collapse text-left text-[14px] leading-relaxed">
            <thead>
              <tr className="border-b border-[#E4DCCB] bg-[#FBF7EF] text-[12px] font-medium uppercase tracking-[0.1em] text-[#5E574B]">
                <th className="px-4 py-3 font-medium">Information</th>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Where it is kept</th>
                <th className="px-4 py-3 font-medium">Why</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE8DA]">
              {HANDLED_DATA_ROWS.map((row) => (
                <tr key={row.information} className="align-top">
                  <td className="px-4 py-3.5 font-medium text-[#23201B]">
                    {row.information}
                  </td>
                  <td className="px-4 py-3.5 text-[#464037]">{row.when}</td>
                  <td className="px-4 py-3.5 text-[#464037]">{row.where}</td>
                  <td className="px-4 py-3.5 text-[#464037]">{row.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p>
          <strong className="font-semibold text-[#23201B]">
            Bookmarks may reveal religious practice.
          </strong>{" "}
          Some laws, such as the GDPR, treat information about religious belief
          as sensitive personal information. The site only saves bookmarks after
          you sign in and agree on Quran Foundation&rsquo;s consent screen, and
          only when you choose to bookmark an āyah.
        </p>

        <p>
          The site does not use analytics, advertising or tracking tools, and
          does not ask for your email address.
        </p>
      </LegalSection>

      <LegalSection heading="What I will not do">
        <ul className="list-disc space-y-2.5 pl-5 marker:text-[#2B6468]">
          <li>Sell, rent or trade your information.</li>
          <li>
            Build advertising profiles or show ads based on what you read or
            bookmark.
          </li>
          <li>
            Mine your bookmarks or reading for any purpose other than showing
            them back to you.
          </li>
          <li>Use your information or bookmarks to train AI models.</li>
          <li>
            Share your information with anyone except the services listed below,
            which the site needs in order to work.
          </li>
        </ul>

        <p>
          I also respect Quran Foundation&rsquo;s Islamic Content Guidelines,
          and I do not alter or misuse the Quran text the site displays.
        </p>
      </LegalSection>

      <LegalSection heading="Services that handle your information">
        {/* Mobile card layout */}
        <div className="space-y-3 sm:hidden">
          <div className="rounded-xl border border-[#E4DCCB] bg-[#FFFDF8] p-4 text-[14px] leading-relaxed">
            <p className="font-medium text-[#23201B]">Quran Foundation</p>
            <dl className="mt-3 space-y-2 border-t border-[#EFE8DA] pt-3 text-[13.5px]">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5E574B]">
                  What it does for the site
                </dt>
                <dd className="mt-0.5 text-[#23201B]">
                  Quran text, translations, recitations, search, Quran.com
                  sign-in and bookmark storage
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5E574B]">
                  Its privacy policy
                </dt>
                <dd className="mt-0.5">
                  <a
                    href="https://quran.com/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
                  >
                    Quran Foundation privacy policy
                  </a>
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-[#E4DCCB] bg-[#FFFDF8] p-4 text-[14px] leading-relaxed">
            <p className="font-medium text-[#23201B]">Replit</p>
            <dl className="mt-3 space-y-2 border-t border-[#EFE8DA] pt-3 text-[13.5px]">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5E574B]">
                  What it does for the site
                </dt>
                <dd className="mt-0.5 text-[#23201B]">
                  Runs the site&rsquo;s server and keeps its technical logs
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5E574B]">
                  Its privacy policy
                </dt>
                <dd className="mt-0.5">
                  <a
                    href="https://replit.com/privacy-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
                  >
                    Replit privacy policy
                  </a>
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-[#E4DCCB] bg-[#FFFDF8] p-4 text-[14px] leading-relaxed">
            <p className="font-medium text-[#23201B]">Substack</p>
            <dl className="mt-3 space-y-2 border-t border-[#EFE8DA] pt-3 text-[13.5px]">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5E574B]">
                  What it does for the site
                </dt>
                <dd className="mt-0.5 text-[#23201B]">
                  Hosts my writing at{" "}
                  <a
                    href="https://heavenlyorder.substack.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
                  >
                    heavenlyorder.substack.com
                  </a>
                  . Only involved if you follow a link there
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5E574B]">
                  Its privacy policy
                </dt>
                <dd className="mt-0.5">
                  <a
                    href="https://substack.com/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
                  >
                    Substack privacy policy
                  </a>
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Desktop table layout */}
        <div className="hidden overflow-x-auto rounded-xl border border-[#E4DCCB] bg-[#FFFDF8] sm:block">
          <table className="w-full border-collapse text-left text-[14px] leading-relaxed">
            <thead>
              <tr className="border-b border-[#E4DCCB] bg-[#FBF7EF] text-[12px] font-medium uppercase tracking-[0.1em] text-[#5E574B]">
                <th className="px-4 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">
                  What it does for the site
                </th>
                <th className="px-4 py-3 font-medium">Its privacy policy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE8DA]">
              <tr className="align-top">
                <td className="px-4 py-3.5 font-medium text-[#23201B]">
                  Quran Foundation
                </td>
                <td className="px-4 py-3.5 text-[#464037]">
                  Quran text, translations, recitations, search, Quran.com
                  sign-in and bookmark storage
                </td>
                <td className="px-4 py-3.5">
                  <a
                    href="https://quran.com/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
                  >
                    Quran Foundation privacy policy
                  </a>
                </td>
              </tr>
              <tr className="align-top">
                <td className="px-4 py-3.5 font-medium text-[#23201B]">
                  Replit
                </td>
                <td className="px-4 py-3.5 text-[#464037]">
                  Runs the site&rsquo;s server and keeps its technical logs
                </td>
                <td className="px-4 py-3.5">
                  <a
                    href="https://replit.com/privacy-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
                  >
                    Replit privacy policy
                  </a>
                </td>
              </tr>
              <tr className="align-top">
                <td className="px-4 py-3.5 font-medium text-[#23201B]">
                  Substack
                </td>
                <td className="px-4 py-3.5 text-[#464037]">
                  Hosts my writing at{" "}
                  <a
                    href="https://heavenlyorder.substack.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
                  >
                    heavenlyorder.substack.com
                  </a>
                  . Only involved if you follow a link there
                </td>
                <td className="px-4 py-3.5">
                  <a
                    href="https://substack.com/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
                  >
                    Substack privacy policy
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p>
          I rely on each provider&rsquo;s data protection terms, which they
          agree to when providing their service. I add a provider to this list
          before the site starts using it.
        </p>
      </LegalSection>

      <LegalSection heading="Where your information goes">
        <p>
          The site&rsquo;s server is in the United States. If you visit from
          another country, your information is transferred there. Where the law
          requires a safeguard for this, such as Standard Contractual Clauses, I
          rely on the ones my providers offer, and I follow the transfer laws
          that apply.
        </p>
      </LegalSection>

      <LegalSection heading="Your choices and rights">
        <ul className="list-disc space-y-2.5 pl-5 marker:text-[#2B6468]">
          <li>
            <strong className="font-semibold text-[#23201B]">Sign out</strong>{" "}
            at any time from the account button. This ends your session on the
            site.
          </li>
          <li>
            <strong className="font-semibold text-[#23201B]">
              Delete my data.
            </strong>{" "}
            The account menu has a &ldquo;Delete my data&rdquo; option. It signs
            you out and erases everything the site&rsquo;s server holds about
            you, including your sign-in tokens.
          </li>
          <li>
            <strong className="font-semibold text-[#23201B]">
              Withdraw access.
            </strong>{" "}
            You can remove Heavenly Order&rsquo;s access from your Quran.com
            account settings. The site also revokes its tokens through Quran
            Foundation&rsquo;s OAuth revocation service when you sign out or
            delete your data.
          </li>
          <li>
            <strong className="font-semibold text-[#23201B]">Bookmarks</strong>{" "}
            stay in your Quran.com account until you remove them there or on
            this site.
          </li>
          <li>
            <strong className="font-semibold text-[#23201B]">
              Reading settings
            </strong>{" "}
            can be cleared by clearing this site&rsquo;s data in your browser.
          </li>
          <li>
            <strong className="font-semibold text-[#23201B]">
              Access and correction.
            </strong>{" "}
            You can ask me what information the site holds about you, and ask me
            to correct or delete it, using the contact details below.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="How long information is kept">
        <ul className="list-disc space-y-2.5 pl-5 marker:text-[#2B6468]">
          <li>
            Sign-in information is kept only while you are signed in, and
            deleted when you sign out or your session ends.
          </li>
          <li>
            If you use &ldquo;Delete my data&rdquo; or ask me to delete it,
            everything is permanently deleted within 30 days, and from backups
            within 90 days.
          </li>
          <li>
            If you delete your Quran.com account, the site deletes anything it
            holds that is linked to it.
          </li>
          <li>Technical logs are deleted after 30 days.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="Security">
        <p>
          The site follows Quran Foundation&rsquo;s security requirements for
          developers (Security Rule 6.9 of the Developer Terms). All connections
          use TLS (HTTPS). Sign-in tokens are encrypted at rest. Only I can
          access the site&rsquo;s server and secrets, and the site&rsquo;s
          secret keys are rotated at least every 90 days. If a security incident
          affects your information, I will begin responding within 24 hours and
          notify those affected as the law requires.
        </p>
      </LegalSection>

      <LegalSection heading="Children">
        <p>
          The site is not directed at children under 13, and sign-in is not
          offered to anyone known to be under 13. If you believe a child under
          13 has signed in, please contact me and I will delete their
          information.
        </p>
      </LegalSection>

      <LegalSection heading="Changes to this policy">
        <p>
          If I change this policy, I will update the effective date at the top.
          For significant changes, I will also post a notice on the site before
          the change takes effect.
        </p>
      </LegalSection>

      <LegalSection heading="Contact">
        <p>
          For privacy questions or requests, write to me at{" "}
          <a
            href="mailto:heavenlyorder.blog@gmail.com"
            className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
          >
            heavenlyorder.blog@gmail.com
          </a>
          . I will reply within 30 days.
        </p>
      </LegalSection>
    </LegalPageLayout>
  );
}
