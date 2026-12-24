import { Cards } from "./Cards";
import { Colours } from "./Colours";
import { Fields } from "./Fields";
import { FrameScene } from "./FrameScene";
import { Heads } from "./Heads";
import { Lines } from "./Lines";
import { Marks } from "./Marks";
import { Overlays } from "./Overlays";
import { Type } from "./Type";
import "./gallery.css";

/** Every part in every state, to work on them and to compare them with the design. */
export function Gallery() {
  return (
    <main className="gallery">
      <h1>Gallery</h1>
      <Overlays />
      <Marks />
      <Heads />
      <Lines />
      <Cards />
      <Fields />
      <FrameScene />
      <Colours />
      <Type />
    </main>
  );
}
