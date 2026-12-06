"use client";

// Reads the query the checkout redirect sends when payments are not yet
// connected, and answers the visitor in plain words instead of raw JSON.
import { useEffect, useState } from "react";

export function CheckoutNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "unavailable" || params.get("billing") === "unavailable") {
      setShow(true);
    }
  }, []);
  if (!show) return null;
  return (
    <p className="notice" role="status">
      Online checkout is not connected yet, so paid plans cannot be bought right now. The free
      upscaler works in full, and you can{" "}
      <a href="/contact/">leave a note</a> and we will tell you when Pro opens.
    </p>
  );
}
