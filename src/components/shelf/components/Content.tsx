import { COLUMNS, ITEMS, SECTIONS, TARGET } from "../content";
import { Item } from "./Item";
import { Roll } from "./Roll";
import s from "./Content.module.css";

/** The folder's contents: list column heads, the row highlight, three section heads and the 18 items. */
export function Content() {
  return (
    <div className={s.content}>
      <div className={s.cols} data-part="cols">
        {COLUMNS.map((c) => (
          <span key={c.label} style={{ left: c.x }}>
            {c.label}
          </span>
        ))}
      </div>
      <div className={s.rowhl} data-part="rowhl" />
      {SECTIONS.map((sec) => (
        <div key={sec.title} className={s.sec} data-part="sec">
          <b>{sec.title}</b>
          {sec.rollTo !== undefined ? (
            <span data-part="sec-count">
              <Roll from={sec.count} to={sec.rollTo} />
              {"\u00a0items"}
            </span>
          ) : (
            <span>{sec.count} items</span>
          )}
          <hr />
        </div>
      ))}
      {ITEMS.map((it, i) => (
        <Item key={it.n} item={it} target={i === TARGET} />
      ))}
    </div>
  );
}
