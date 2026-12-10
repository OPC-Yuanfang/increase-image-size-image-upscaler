// The site's own visual recipe slot. The Optical Cobalt redesign moved every
// rule into app/globals.css (the Tailwind v4 theme + the site's styles), so
// this sheet is deliberately empty: PageRenderer links nothing when it is
// falsy, and the old amber token sheet must never come back — it redefined
// :root, body, headings and the tool's controls against the approved palette.
export const recipeStyles: string = "";
