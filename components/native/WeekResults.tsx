"use client";

// This week's real results, counted by the site's own records
// (GET /api/stats/week reads shipsite_events). Nothing is invented: until the
// endpoint answers, nothing is shown; what it returns is what the page says.
import { useEffect, useState } from "react";

export default function WeekResults() {
  const [results, setResults] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/stats/week")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive && data && typeof data.results === "number") setResults(data.results);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (results === null) return null;
  return (
    <p className="lede week-results">
      Upscales completed in the last 7 days: <strong>{results}</strong> — counted from this site&apos;s own records.
    </p>
  );
}
