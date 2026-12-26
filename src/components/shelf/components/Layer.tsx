import { Content } from "./Content";
import { Drag } from "./Drag";
import { Sidebar } from "./Sidebar";
import { Toolbar } from "./Toolbar";
import s from "./Layer.module.css";

/** One full copy of the window in one tint. The scene stacks two and dissolves the top one to swap tints. */
export function Layer({ tint, part }: { tint: "mint" | "lav"; part: "layer-a" | "layer-b" }) {
  return (
    <div className={s.layer} data-tint={tint} data-part={part}>
      <div className={s.blobs}>
        <i />
        <i />
        <i />
      </div>
      <Sidebar />
      <section className={s.main}>
        <div className={s.bloom} />
        <Toolbar />
        <Content />
      </section>
      <Drag />
    </div>
  );
}
