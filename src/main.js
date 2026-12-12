import "@fontsource-variable/public-sans";
import "./style.css";
import { inject } from "@vercel/analytics";
import { books, projects, work, education, links } from "./data.js";

inject();

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n[k] = v;
  n.append(...kids.filter((k) => k != null && k !== false));
  return n;
}

// "Name, detail" on the left, an optional aside on the right.
function row(name, detail, aside, href) {
  const external = href && !href.startsWith("mailto:") && !href.startsWith("/");
  const label = href
    ? el("a", { href, ...(external && { target: "_blank", rel: "noopener noreferrer" }) }, name)
    : el("span", {}, name);
  return el(
    "li",
    { className: "row" },
    el("span", { className: "row__main" }, label, detail && el("span", { className: "row__comma" }, ", "), detail && el("span", { className: "row__detail" }, detail)),
    aside && el("span", { className: "row__aside" }, aside),
  );
}

function section(title, rows, extra) {
  return el(
    "section",
    { className: "section" },
    el("h2", {}, title),
    el("div", {}, el("ul", { className: "rows" }, ...rows), extra),
  );
}

// Books: the first few, the rest behind a toggle.
const SHOWN = 6;
const reading = books.flatMap(({ list }) => list.map(([title, author]) => row(title, author)));
const more = reading.length > SHOWN && el(
  "details",
  { className: "more" },
  el("summary", {}, `${reading.length - SHOWN} more`),
  el("ul", { className: "rows" }, ...reading.slice(SHOWN)),
);

document.querySelector("#sections").append(
  section("Work", work.map(([place, role, years, href]) => row(place, role, years, href))),
  section("Study", education.map(([place, what, years, href]) => row(place, what, years, href))),
  section("Software", projects.map(([name, about, href]) => row(name, about, null, href))),
  section("Reading", reading.slice(0, SHOWN), more),
  section("Find me", links.map(([label, shown, href]) => row(label, shown, null, href))),
);

// ── theme ────────────────────────────────────────────────────────

const root = document.documentElement;
const toggle = document.querySelector(".theme");
const label = () => toggle.setAttribute("aria-label", `Switch to ${root.dataset.theme === "dark" ? "light" : "dark"} mode`);
label();
toggle.addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", root.dataset.theme);
  label();
});
