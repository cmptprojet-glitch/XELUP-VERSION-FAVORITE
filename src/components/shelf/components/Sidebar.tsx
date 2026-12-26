import { BRAND, PINNED, SEARCH, SPACES, STORAGE } from "../content";
import { MarkGlyph, NavGlyph, SearchGlyph } from "./Icons";
import s from "./Sidebar.module.css";

/** Brand, search, the pinned places (with the hover pill), spaces and storage. */
export function Sidebar() {
  return (
    <aside className={s.side}>
      <div className={s.brand}>
        <span className={s.mark}>
          <MarkGlyph />
        </span>
        <b>{BRAND.name}</b>
        <em>{BRAND.version}</em>
      </div>
      <div className={s.search}>
        <SearchGlyph />
        {SEARCH.placeholder}
        <kbd>{SEARCH.shortcut}</kbd>
      </div>
      <div className={s.label}>Pinned</div>
      <div className={s.nav} data-part="pinned">
        <div className={s.hov} data-part="hov" />
        {PINNED.map((p) => (
          <div key={p.label} className={p.active ? `${s.item} ${s.active}` : s.item} data-part="item">
            <NavGlyph icon={p.icon} />
            {p.label}
            {p.count !== undefined && <span className={s.n}>{p.count}</span>}
          </div>
        ))}
      </div>
      <div className={s.label}>Spaces</div>
      <div className={s.nav}>
        {SPACES.map((p) => (
          <div key={p.label} className={s.item}>
            <span className={s.dot} style={{ background: p.dot }} />
            {p.label}
            <span className={s.n}>{p.count}</span>
          </div>
        ))}
      </div>
      <div className={s.storage}>
        <div className={s.row}>
          <b>{STORAGE.label}</b>
          <span>{STORAGE.used}</span>
        </div>
        <div className={s.bar}>
          <i />
        </div>
      </div>
    </aside>
  );
}
