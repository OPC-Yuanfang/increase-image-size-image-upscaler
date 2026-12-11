"use client";

// Reads the query the checkout redirect sends when payments are not yet
// connected, and answers the visitor in plain words instead of raw JSON.
import { useEffect, useState } from "react";

export function CheckoutNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const billing = params.get("billing");
    if (
      params.get("checkout") === "unavailable" ||
      billing === "unavailable" ||
      billing === "signin" ||
      billing === "manage"
    ) {
      setShow(true);
    }
  }, []);
  if (!show) return null;
  const billing = new URLSearchParams(window.location.search).get("billing");
  return (
    <p className="notice" role="status">
      {billing === "signin" ? (
        <>
          To manage or cancel your subscription, first sign in with the Google account that
          bought Pro, then open the Manage subscription control below the plan cards.
        </>
      ) : billing === "manage" ? (
        <>
          You are signed in. The Manage subscription control below the plan cards opens the
          billing portal for the Google account you are using, where the plan can be changed or
          cancelled; the plan then stays active until the end of the paid period. If no Pro plan
          is attached to this account yet, <a href="/contact/">leave a note</a> with the email
          address on the receipt and we will find it.
        </>
      ) : (
        <>
          Online checkout is not connected yet, so paid plans cannot be bought right now. The
          free upscaler works in full, and you can{" "}
          <a href="/contact/">leave a note</a> and we will tell you when Pro opens.
        </>
      )}
    </p>
  );
}
