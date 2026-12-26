import s from "./Roll.module.css";

/** A one-digit counter: shows `from`, rolls up to `to` when the engine moves its two lines by one line. */
export function Roll({ from, to }: { from: string | number; to: string | number }) {
  return (
    <span className={s.roll} data-part="roll">
      <i>{from}</i>
      <i>{to}</i>
    </span>
  );
}
