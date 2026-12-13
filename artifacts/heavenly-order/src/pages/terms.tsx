import { Link } from "wouter";
import { LegalPageLayout, LegalSection } from "@/components/legal-layout";

export default function TermsPage() {
  return (
    <LegalPageLayout
      documentTitle="Terms of Service"
      title="Heavenly Order: Terms of Service"
      effectiveDate="December 8, 2026"
      intro={
        <p>
          These terms govern your use of Heavenly Order at heavenlyorder.app
          (&ldquo;the site&rdquo;). The site is run by Munir Eltal, author of
          the book <em>Heavenly Order</em> (&ldquo;I&rdquo;, &ldquo;me&rdquo;).
          By using the site, you agree to these terms. If you do not agree,
          please do not use it.
        </p>
      }
    >
      <LegalSection heading="What the site is">
        <p>
          Heavenly Order is a study aid. It shows the ring, mirror and parallel
          structures that I and other scholars have observed in the Quran, sūrah
          by sūrah, alongside the Arabic text and an English translation.
        </p>
        <p>
          The structures and explanations on the site are scholarly readings.
          They are not religious rulings (<em>fatāwā</em>), and they are not{" "}
          <em>tafsīr</em> (exegesis) in the traditional sense. Where more than
          one reading of a sūrah is shown, each is offered as a possible
          structure, and none is presented as the only correct one.
        </p>
        <p>
          The site is free to use. I may add, change or remove features or
          sūrahs at any time.
        </p>
      </LegalSection>

      <LegalSection heading="Accounts and Quran.com sign-in">
        <p>
          You can read everything on the site without an account. To save
          bookmarks, you can sign in with your Quran.com account (Quran ID),
          which is run by Quran Foundation.
        </p>
        <ul className="list-disc space-y-2.5 pl-5 marker:text-[#2B6468]">
          <li>
            I do not create or hold passwords for you. Sign-in happens on Quran
            Foundation&rsquo;s pages, and their terms and privacy policy apply
            to your Quran.com account.
          </li>
          <li>
            Bookmarks you save on the site are stored in your Quran.com account,
            not by me. You can see and remove them on Quran.com.
          </li>
          <li>
            You can sign out at any time, and you can withdraw the site&rsquo;s
            access from your Quran.com account settings.
          </li>
          <li>
            You are responsible for keeping your Quran.com account secure.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="Who owns what">
        <p>
          The site brings together material from several sources. Each keeps its
          own rights.
        </p>
        <ul className="list-disc space-y-2.5 pl-5 marker:text-[#2B6468]">
          <li>
            <strong className="font-semibold text-[#23201B]">
              The Quran text, translations and recitations
            </strong>{" "}
            are provided by Quran Foundation through its developer platform.
            Quran data provided by Quran Foundation. The English translation is
            Sahih International, and each recitation is credited to its reciter.
            These are subject to Quran Foundation&rsquo;s terms and to the
            rights of their publishers.
          </li>
          <li>
            <strong className="font-semibold text-[#23201B]">
              The structures and connection explanations marked as mine
            </strong>{" "}
            come from my book <em>Heavenly Order</em> and are &copy; Munir
            Eltal. All rights reserved.
          </li>
          <li>
            <strong className="font-semibold text-[#23201B]">
              Structures proposed by other scholars
            </strong>{" "}
            are credited by name where they appear, such as George
            Archer&rsquo;s ring reading of Sūrat ʿAbasa. The credit stays with
            them.
          </li>
          <li>
            <strong className="font-semibold text-[#23201B]">
              The site&rsquo;s design, code and diagrams
            </strong>{" "}
            are &copy; Munir Eltal.
          </li>
        </ul>
        <p>
          You may quote short passages of my explanations for personal study,
          teaching or discussion, with credit to <em>Heavenly Order</em> and a
          link to the site. Please do not copy whole sūrah analyses, republish
          the explanations as your own, or collect them into another app, book
          or dataset without my written permission.
        </p>
      </LegalSection>

      <LegalSection heading="Using and sharing the site">
        <p>
          You are welcome to share links to the site, the share images it makes
          of a sūrah&rsquo;s structure, and links to individual āyāt. When you
          do, please leave the credit and link on the image in place.
        </p>
        <p>Please do not:</p>
        <ul className="list-disc space-y-2.5 pl-5 marker:text-[#2B6468]">
          <li>
            copy the site&rsquo;s content in bulk, by hand or with automated
            tools such as scrapers;
          </li>
          <li>use the site&rsquo;s content to train AI models;</li>
          <li>
            present the site&rsquo;s content in a way that changes its meaning
            or attributes it to someone else;
          </li>
          <li>
            try to break, overload or get around the security of the site or of
            Quran Foundation&rsquo;s services;
          </li>
          <li>use the site for anything unlawful.</li>
        </ul>
        <p>I may limit or block access for anyone who does these things.</p>
      </LegalSection>

      <LegalSection heading="Other services and your privacy">
        <p>The site relies on services run by others:</p>
        <ul className="list-disc space-y-2.5 pl-5 marker:text-[#2B6468]">
          <li>
            <strong className="font-semibold text-[#23201B]">
              Quran Foundation
            </strong>{" "}
            supplies the Quran text, translations, audio and Quran.com sign-in.
          </li>
          <li>
            <strong className="font-semibold text-[#23201B]">Substack</strong>{" "}
            hosts my writing at{" "}
            <a
              href="https://heavenlyorder.substack.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
            >
              heavenlyorder.substack.com
            </a>
            , which the site links to.
          </li>
          <li>
            <strong className="font-semibold text-[#23201B]">Replit</strong>{" "}
            hosts the site itself.
          </li>
        </ul>
        <p>
          Each service has its own terms and privacy policy, and I am not
          responsible for how they run. If a service is unavailable, parts of
          the site may not work for a time.
        </p>
        <p>
          How the site handles information about you is described in the Privacy
          Policy at{" "}
          <Link
            href="/privacy"
            data-testid="link-terms-privacy"
            className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
          >
            heavenlyorder.app/privacy
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection heading="No warranty">
        <p>
          I take care with the accuracy of the site, but it is provided
          &ldquo;as is&rdquo; and &ldquo;as available.&rdquo; I do not promise
          that it will always be available, free of errors, or that every
          structure or explanation is correct. Please check anything important
          against the Arabic text and trusted scholars.
        </p>
      </LegalSection>

      <LegalSection heading="Limits on liability">
        <p>
          To the fullest extent the law allows, I am not liable for any indirect
          or consequential loss arising from your use of the site, or from your
          being unable to use it. The site is free, and my total liability to
          you for any claim is limited to US$50.
        </p>
      </LegalSection>

      <LegalSection heading="Changes to these terms">
        <p>
          I may update these terms as the site grows. When I do, I will change
          the effective date at the top. If a change is significant, I will note
          it on the site. Using the site after a change means you accept the
          updated terms.
        </p>
      </LegalSection>

      <LegalSection heading="Governing law">
        <p>
          These terms are governed by the laws of the State of California,
          United States. Any dispute will be handled in the courts of Orange
          County, California, unless the law where you live requires otherwise.
        </p>
      </LegalSection>

      <LegalSection heading="Contact">
        <p>
          Questions about these terms can be sent to me through{" "}
          <a
            href="https://heavenlyorder.substack.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
          >
            heavenlyorder.substack.com
          </a>{" "}
          or at{" "}
          <a
            href="mailto:heavenlyorder.blog@gmail.com"
            className="text-[#2B6468] underline decoration-[#2B6468]/40 underline-offset-4 transition-colors hover:decoration-[#2B6468]"
          >
            heavenlyorder.blog@gmail.com
          </a>
          .
        </p>
      </LegalSection>
    </LegalPageLayout>
  );
}
