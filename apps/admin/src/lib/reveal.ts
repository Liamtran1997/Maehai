/** ref of a form that opens beside a list. On a phone it opens above the list, out of sight of the button that was pressed. */
export const reveal = (el: HTMLElement | null) => {
  if (el && window.matchMedia("(max-width: 1099px)").matches) el.scrollIntoView({ block: "start" });
};
