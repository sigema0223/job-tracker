"use client";

import { useState, type ReactNode } from "react";

/** A table row with a ▾ toggle that opens a full-width detail row under it. */
export default function ExpandRow({ cells, detail, colSpan, label }: { cells: ReactNode; detail: ReactNode; colSpan: number; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr className={open ? "xrow open" : "xrow"}>
        <td className="xcell">
          <button
            type="button"
            className="xbtn"
            aria-expanded={open}
            aria-label={`${label} 상세정보 ${open ? "닫기" : "열기"}`}
            onClick={() => setOpen(!open)}
          >
            {open ? "▴" : "▾"}
          </button>
        </td>
        {cells}
      </tr>
      {open && (
        <tr className="xdetail">
          <td colSpan={colSpan}>{detail}</td>
        </tr>
      )}
    </>
  );
}
