import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { MastersNav } from "@/components/robo/masters/MastersNav";
import { MasterPageHead } from "@/components/robo/masters/mastersParts";
import { masterListsOnly } from "../access";
import { DesignsMaster } from "@/components/robo/masters/DesignsMaster";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Designs | Pacific ERP" };

export default async function RoboDesignsPage() {
  await masterListsOnly();
  return (
    <Shell>
      <MasterPageHead icon="designs" title="Designs">
        Master list of robo designs. Expand a design to see the programs linked to it.
      </MasterPageHead>
      <MastersNav active="designs" />
      <DesignsMaster />
    </Shell>
  );
}
