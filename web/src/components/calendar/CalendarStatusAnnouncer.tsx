export function CalendarStatusAnnouncer({ message, error = false }: { message: string; error?: boolean }) {
  return <div className="calendar-status-announcer" role={error ? "alert" : "status"} aria-live={error ? "assertive" : "polite"}>{message}</div>;
}
