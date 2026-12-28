// /refund/ — the refund policy document, rendered on the legal pages' shared
// skeleton (DocPage): a quiet reading column, the document's sections in the
// copy's order, the standard chrome. The copy lives in content/refund.json.
import DocPage from "./DocPage";
import type { NativeRouteProps } from "./registry";

export default function RefundPage(props: NativeRouteProps) {
  return <DocPage {...props} />;
}
