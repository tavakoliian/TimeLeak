export type FocusSessionStatus = 'completed' | 'stopped';

export interface FocusSession {
  id: string;
  dateKey: string; // Local YYYY-MM-DD of session start
  startTimeIso: string;
  endTimeIso: string;
  durationSeconds: number;
  plannedSeconds: number;
  status: FocusSessionStatus;
  label?: string;
}

export interface HourSegment {
  startMinute: number; // 0..60
  endMinute: number; // 0..60
}

export interface HourlyBreakdown {
  hour: number; // 0..23
  focusedSeconds: number; // 0..3600
  unfocusedSeconds: number; // 0..3600
  fillPercent: number; // 0..100
  segments: HourSegment[];
}

export interface DailyFocusSummary {
  dateKey: string;
  focusedSeconds: number;
  unfocusedSeconds: number;
  sessionCount: number;
  hourlyBreakdown?: HourlyBreakdown[];
}
