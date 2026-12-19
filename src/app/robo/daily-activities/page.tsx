import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { DailyActivitiesClient } from "@/components/daily-activities/DailyActivitiesClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Daily Activities | Pacific ERP" };

/**
 * Robo → Daily Activities (CR-015, 19 Dec 2026). The same page the Chromia side
 * shows, over the same tables, as the two Attendance pages are: only the API
 * door differs, because only the gate does. See lib/daily-activities/server.ts.
 */
export default async function RoboDailyActivitiesPage() {
  return (
    <Shell>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Daily Activities</h1>
        <p className="mt-1 max-w-2xl text-sm text-gray-500">
          What each operator worked on today. One record for both lines, whichever ERP it is entered from.
        </p>
      </div>
      <DailyActivitiesClient api="/api/robo/daily-activities" />
    </Shell>
  );
}
