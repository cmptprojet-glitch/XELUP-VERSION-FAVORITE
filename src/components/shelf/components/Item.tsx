import { FILE_META, KIND, PHOTO, type Item as ItemData } from "../content";
import { Folder } from "./Folder";
import { Roll } from "./Roll";
import s from "./Item.module.css";

/**
 * One entry, laid out by the engine for grid or list: the list-row extras (Modified, Kind, rule), the icon,
 * the name and the meta (item count, or the photo's size). The count's last digit can roll up by one.
 */
export function Item({ item, target }: { item: ItemData; target: boolean }) {
  const d = String(item.c ?? "");
  const last = d.slice(-1);
  const head = d.slice(0, -1);
  return (
    <div className={s.it} data-part="it">
      <div className={s.ex} data-part="ex">
        <span style={{ left: 980 }}>{item.mod}</span>
        <span style={{ left: 1240 }}>{item.file ? KIND.file : KIND.folder}</span>
        <i />
      </div>
      <div className={s.ic} data-part="ic">
        {item.file ? (
          <div className={s.file}>
            <img src={PHOTO} alt="" />
          </div>
        ) : (
          <Folder target={target} />
        )}
      </div>
      <div className={s.nm} data-part="nm">
        {item.n}
      </div>
      {item.file ? (
        <div className={`${s.mt} ${s.f}`} data-part="mt">
          {FILE_META}
        </div>
      ) : (
        <div className={s.mt} data-part="mt">
          <span>
            {head}
            <Roll from={last} to={(+last + 1) % 10} />
          </span>
          <span>items</span>
        </div>
      )}
    </div>
  );
}
