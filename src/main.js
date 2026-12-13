import "@fontsource/libre-baskerville/400.css";
import "./style.css";
import { inject } from "@vercel/analytics";
import { experiments } from "./data.js";

inject();

// The experiments from data.js: name, what it is, the numbers on one line,
// and one thing I did.
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const box = document.querySelector(".experiments");
for (const x of experiments) {
  const art = el("article", "experiment");
  const head = el("h3");
  const name = el(x.href ? "a" : "span", null, x.name);
  if (x.href) {
    name.href = x.href;
    name.target = "_blank";
    name.rel = "noopener noreferrer";
  }
  head.append(name);
  art.append(head, el("p", null, x.what));
  if (x.numbers?.length) {
    const funnel = el("p", "funnel");
    x.numbers.forEach((n, i) => {
      if (i) funnel.append(el("span", "sep", " · "));
      funnel.append(n);
    });
    art.append(funnel);
  }
  if (x.did) art.append(el("p", "detail", x.did));
  box.append(art);
}
