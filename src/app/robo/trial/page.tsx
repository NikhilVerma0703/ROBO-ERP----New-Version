import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { TrialEntryForm } from "@/components/robo/trial/TrialEntryForm";
import { canDeleteRoboSlab } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Trial Slab Entry | Pacific ERP" };

/**
 * Trial Slab Entry (CR-003, 20 Nov 2026) — directly below Slab Entry in the
 * sidebar. The same flow as Slab Entry (Batch setup → Slab entry → Recent
 * slabs), with Edit setup, Close Batch and New trial setup (CR-005: a trial
 * setup takes any number of trial slabs; a slab that needs its own
 * configuration gets a New trial setup). Trial slabs are ordinary production
 * slabs: they count in every total, report and download, are numbered in their
 * batch's one S.No. sequence with its regular slabs, and show in Slab Records as
 * "D-1506 (Trial Slab)".
 */
export default async function TrialSlabEntryPage() {
  const canDelete = await canDeleteRoboSlab();
  return (
    <Shell>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Trial slab entry</h1>
        <p className="mt-1 max-w-2xl text-sm text-gray-500">
          Save a trial batch setup — programs, liquids, powders and reference photos — then enter its trial slabs.
          Use New trial setup for a slab that needs a different configuration, and Close Batch when the trial batch
          is done. Trial slabs count in production like any other slab, in their batch&rsquo;s S.No. sequence.
        </p>
      </div>
      <TrialEntryForm canDelete={canDelete} />
    </Shell>
  );
}
