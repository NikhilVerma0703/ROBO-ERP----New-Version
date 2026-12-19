import type { OperatorRef, SessionView, UnfinishedView, UpdateStatus } from "@/lib/robo/cleaning";

/** What every cleaning read and save answers with. */
export interface CleaningPayload {
  session: SessionView | null;
  /** The Attendance roster as it is now, in its own order. */
  operators: OperatorRef[];
  /** The server's clock, ISO. */
  now: string;
  /** For an operator on a record not started yet: the unfinished ones to complete first (CR-012). */
  blocked: UnfinishedView[];
}

/** What is filled in on a row and not saved yet. */
export interface RowDraft {
  /** The row's version when the filling began: the save is made against it. */
  version: number;
  status: UpdateStatus | null;
  operatorIds: string[];
  /** undefined: the remark is not being changed. */
  maintenance?: string;
  production?: string;
  error?: string;
}

export const photoUrl = (id: string, v: "edited" | "original") => `/api/robo/cleaning/photos/${id}?v=${v}`;
