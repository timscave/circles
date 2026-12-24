import { Colours } from "./Colours";
import { Type } from "./Type";
import "./gallery.css";

/** Every part in every state, to work on them and to compare them with the design. */
export function Gallery() {
  return (
    <main className="gallery">
      <h1>Gallery</h1>
      <Colours />
      <Type />
    </main>
  );
}
