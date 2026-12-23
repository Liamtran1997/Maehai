import { notFound } from "next/navigation";

/** Any address that is not a page of the shop shows our own "not found", in the right language. */
export default function Unknown() {
  notFound();
}
