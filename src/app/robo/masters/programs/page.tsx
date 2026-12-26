import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { MastersNav } from "@/components/robo/masters/MastersNav";
import { MasterPageHead } from "@/components/robo/masters/mastersParts";
import { masterListsOnly } from "../access";
import { ProgramsMaster } from "@/components/robo/masters/ProgramsMaster";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Programs | Pacific ERP" };

export default async function RoboProgramsPage() {
  await masterListsOnly();
  return (
    <Shell>
      <MasterPageHead icon="programs" title="Programs">
        Master list of robo programs. Each program belongs to a design.
      </MasterPageHead>
      <MastersNav active="programs" />
      <ProgramsMaster />
    </Shell>
  );
}
