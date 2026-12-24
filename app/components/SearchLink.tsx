"use client";

import PageLink from "./PageLink";

/** Goes to the search box, or puts the cursor in it when the page already has one. */
export default function SearchLink() {
  return (
    <PageLink href="/#search" onClick={(event) => {
      const box = document.getElementById("search");
      if (!box) return;
      event.preventDefault();
      box.focus();
    }}>Search</PageLink>
  );
}
