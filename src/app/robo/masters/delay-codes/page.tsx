import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { MastersNav } from "@/components/robo/masters/MastersNav";
import { MasterPageHead } from "@/components/robo/masters/mastersParts";
import { masterListsOnly } from "../access";
import { DelayCodesMaster } from "@/components/robo/masters/DelayCodesMaster";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Delay Codes | Pacific ERP" };

export default async function RoboDelayCodesPage() {
  await masterListsOnly();
  return (
    <Shell>
      <MasterPageHead icon="delay-codes" title="Delay Codes">
        Lettered delay-code categories matching the official DELAYS LIST sheet.
      </MasterPageHead>
      <MastersNav active="delay-codes" />
      <DelayCodesMaster />
    </Shell>
  );
}
