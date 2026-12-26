import { PHOTO } from "../content";
import s from "./Drag.module.css";

/** The photo being dragged: a lifted copy of its tile with a count badge, moved by the engine. */
export function Drag() {
  return (
    <div className={s.drag} data-part="drag">
      <div className={s.file}>
        <img src={PHOTO} alt="" />
      </div>
      <div className={s.badge} data-part="badge">
        1
      </div>
    </div>
  );
}
