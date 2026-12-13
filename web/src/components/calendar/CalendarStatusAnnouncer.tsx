export function CalendarStatusAnnouncer({ message, tone }: { message: string; tone: "success" | "error" }) {
  return (
    <div
      className="calendar-status-announcer"
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
    >
      {message}
    </div>
  );
}
