import { EMPTY_FRAME, FrameContext, type FrameData } from "../frame/FrameData";
import { Sidebar } from "../frame/Sidebar";
import { Section } from "./Section";
import { CIRCLES } from "./sample";

const FULL: FrameData = { ...EMPTY_FRAME, counts: { today: 2 }, circles: CIRCLES };

/** The sidebar with an address book, and on the first day. */
export function FrameScene() {
  return (
    <Section name="Sidebar" top>
      {[FULL, EMPTY_FRAME].map((data) => (
        <FrameContext value={data} key={data.counts.today}>
          <div className="gallery-sidebar">
            <Sidebar path="/" />
          </div>
        </FrameContext>
      ))}
    </Section>
  );
}
