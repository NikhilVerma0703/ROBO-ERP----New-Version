import Link from "next/link";

/** Delay Codes and Cleaning Inspection/Points are the two lists used every day,
 *  so they are drawn larger, bold and in a colour of their own (CR-012). */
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
    on: "bg-orange-600 text-white shadow-sm", off: "border-2 border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100",
  },
  {
    key: "cleaning-points", href: "/robo/masters/cleaning-points", label: "Cleaning Inspection/Points",
    on: "bg-emerald-700 text-white shadow-sm", off: "border-2 border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
  },
] as const;

export function MastersNav({ active }: { active: (typeof LINKS)[number]["key"] }) {
  return (
    <nav className="mb-6 flex flex-wrap items-center gap-1.5">
      {LINKS.map(l => (
        <Link
          key={l.key}
          href={l.href}
          className={"on" in l
            ? `inline-flex items-center rounded-full px-4 py-2 text-sm font-bold transition ${l.key === active ? `border-2 border-transparent ${l.on}` : l.off}`
            : `inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
            l.key === active
              ? "bg-brand text-white"
              : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          }`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
