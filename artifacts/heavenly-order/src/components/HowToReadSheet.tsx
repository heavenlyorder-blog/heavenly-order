import { BottomSheet } from "./BottomSheet";

interface HowToReadSheetProps {
  open: boolean;
  onClose: () => void;
}

export function HowToReadSheet({ open, onClose }: HowToReadSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      ariaLabel="How to read this page"
      heightClass="max-h-[82dvh]"
      header={
        <h2
          className="m-0 font-serif text-[22px] font-medium"
          style={{ color: "var(--ho-ink)" }}
        >
          How to read this page
        </h2>
      }
    >
      <ol
        className="m-0 mt-2 pl-5 flex flex-col gap-3 font-serif text-[16px] leading-[1.5] list-decimal"
        style={{ color: "var(--ho-text)" }}
      >
        <li>
          The sūrah is divided into sections. Sections that share a letter, such
          as A and A′, answer each other.
        </li>
        <li>
          The shape at the top shows the pairs. Read down the left side, then
          back up the right. A section standing alone at the bottom is the
          center.
        </li>
        <li>
          As you read, the line above each section tells you whether you are
          going in toward the center, at the turn, or coming back out.
        </li>
        <li>
          Tap Connections under any section to see how it relates to its twin.
          Sections marked Inner structure have a structure of their own inside.
        </li>
        <li>
          Some sūrahs can be read in more than one way. Switch between the
          readings under the shape.
        </li>
        <li>
          Tap the bar at the top of the screen at any time to see the whole
          shape and go to any section.
        </li>
        <li>
          Tap an āyah number to share it or open it on Quran.com.
        </li>
      </ol>
    </BottomSheet>
  );
}
