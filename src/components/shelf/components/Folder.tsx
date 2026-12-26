import { PHOTO } from "../content";
import s from "./Folder.module.css";

/**
 * A folder icon (168 × 136): glow, floor shadow, back with its tab, two papers, a front panel that tilts open.
 * The target folder's front paper is a photo print, shown once the dragged photo lands.
 */
export function Folder({ target }: { target: boolean }) {
  return (
    <div className={s.fold} data-part="fold">
      <div className={s.gl} data-part="gl" />
      <div className={s.sh} />
      <div className={s.bk} />
      <div className={`${s.pp} ${s.p2}`} data-part="pp" />
      <div className={target ? `${s.pp} ${s.ph}` : s.pp} data-part="pp">
        {target && <img src={PHOTO} alt="" />}
      </div>
      <div className={s.fr} data-part="fr" />
    </div>
  );
}
