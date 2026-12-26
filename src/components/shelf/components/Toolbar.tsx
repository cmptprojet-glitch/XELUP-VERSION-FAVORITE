import { TINT_LABEL, TITLE } from "../content";
import { ChevronGlyph, GridGlyph, ListGlyph } from "./Icons";
import s from "./Toolbar.module.css";

/** Back / forward, the folder's title and path, the grid / list toggle, the Tint switch and the avatar. */
export function Toolbar() {
  return (
    <div className={s.tool}>
      <div className={s.navbtn}>
        <i>
          <ChevronGlyph dir="back" />
        </i>
        <i>
          <ChevronGlyph dir="forward" />
        </i>
      </div>
      <div className={s.title}>
        <b>{TITLE.name}</b>
        <span>{TITLE.path}</span>
      </div>
      <div className={s.tright}>
        <div className={s.seg}>
          <span className={s.ind} data-part="ind" />
          <i data-part="seg-grid">
            <GridGlyph />
          </i>
          <i data-part="seg-list">
            <ListGlyph />
          </i>
        </div>
        <div className={s.tint}>
          {TINT_LABEL}
          <div className={s.switch} data-part="switch">
            <span className={s.fill} data-part="fill" />
            <span className={s.th} data-part="thumb" />
          </div>
        </div>
        <div className={s.avatar} />
      </div>
    </div>
  );
}
