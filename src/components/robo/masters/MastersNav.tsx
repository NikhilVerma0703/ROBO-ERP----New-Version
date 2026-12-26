import Link from "next/link";
import { Glyph, MASTER_ICON } from "./mastersParts";

/** Delay Codes and Cleaning Inspection/Points are the two lists used every day,
 *  so they are drawn larger, bold and in a colour of their own (CR-012), after a
 *  rule that sets them apart from the other five (CR-027). */
const LINKS = [
  { key: "designs", href: "/robo/masters/designs", label: "Designs" },
  { key: "programs", href: "/robo/masters/programs", label: "Programs" },
  { key: "tools", href: "/robo/masters/tools", label: "Tools" },
  { key: "liquids", href: "/robo/masters/liquids", label: "Liquids" },
  { key: "powders", href: "/robo/masters/powders", label: "Powders" },
  // Operators removed — the section is gone from Masters. The RoboOperator
  // model and its seed stay in the database, untouched; nothing surfaces them.
  {
    key: "delay-codes", href: "/robo/masters/delay-codes", label: "Delay Codes",
    on: "border-orange-600 bg-orange-600 text-white shadow-sm", off: "border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100",
  },
  {
    key: "cleaning-points", href: "/robo/masters/cleaning-points", label: "Cleaning Inspection/Points",
    on: "border-emerald-700 bg-emerald-700 text-white shadow-sm", off: "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
  },
] as const;

type Tab = (typeof LINKS)[number];

export function MastersNav({ active }: { active: Tab["key"] }) {
  const tab = (l: Tab) => (
    <Link
      key={l.key}
      href={l.href}
      aria-current={l.key === active ? "page" : undefined}
      className={"on" in l
        ? `inline-flex h-10 items-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-bold transition ${l.key === active ? l.on : l.off}`
        : `inline-flex h-9 items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
        l.key === active
          ? "bg-brand text-white shadow-sm"
          : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
      }`}
    >
      <Glyph d={MASTER_ICON[l.key]} className="h-4 w-4" />
      {l.label}
    </Link>
  );
  return (
    <nav aria-label="Master lists" className="mb-6 flex max-w-5xl flex-wrap items-center gap-1.5 rounded-2xl border border-gray-200/80 bg-white p-2 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      {LINKS.filter((l) => !("on" in l)).map(tab)}
      <span aria-hidden="true" className="mx-1.5 hidden h-7 w-px bg-gray-200 sm:block" />
      {LINKS.filter((l) => "on" in l).map(tab)}
    </nav>
  );
}
