// Single place that loads the site's two next/font faces and exposes their CSS
// variable classes. PageRenderer applies them to <html>; app/layout.tsx must
// NOT wrap {children} in a div for them — the children carry the document
// element and html > div is invalid HTML (broke hydration with React error
// "In HTML, <div> cannot be a child of <html>").
import { Onest, Spline_Sans_Mono } from "next/font/google";

export const onest = Onest({ subsets: ["latin"], variable: "--font-onest", display: "swap" });
export const splineMono = Spline_Sans_Mono({
  subsets: ["latin"],
  variable: "--font-spline-mono",
  display: "swap",
});

export const fontVariables = `${onest.variable} ${splineMono.variable}`;
export const onestVariables = onest.variable;
export const splineMonoVariables = splineMono.variable;
