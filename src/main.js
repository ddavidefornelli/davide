import "@fontsource/libre-baskerville/400.css";
import "./style.css";
import { inject } from "@vercel/analytics";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { running } from "./running.js";
import { projects, selected, books, formspree } from "./data.js";
import { waves } from "./waves.js";

inject();

// Smooth, gliding scroll for the wheel and trackpad on wide screens; narrow
// ones snap page by page with the browser's own scrolling, which Lenis would
// fight. Off for people who ask for less motion.
if (matchMedia("(min-width: 800px)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  new Lenis({ autoRaf: true, lerp: 0.1 });
}

// "I ran X kilometers this year."
const ran = document.querySelector(".ran");
if (ran && running.year === new Date().getFullYear() && running.km > 0) {
  ran.querySelector(".km").textContent = running.km.toLocaleString("en-US");
  ran.hidden = false;
}

// The selected projects from data.js, one card each: the whole card links to the project when there is a link.
const list = document.querySelector(".projects");
const chosen = selected.map((name) => projects.find(([n]) => n === name)).filter(Boolean);
for (const [name, about, href] of chosen) {
  const li = document.createElement("li");
  const card = document.createElement(href ? "a" : "div");
  card.className = "card";
  if (href) {
    card.href = href;
    card.target = "_blank";
    card.rel = "noopener noreferrer";
  }
  const title = document.createElement("h3");
  title.textContent = name;
  const p = document.createElement("p");
  p.textContent = about;
  card.append(title, p);
  li.append(card);
  list.append(li);
}

waves(document.querySelector(".waves canvas"));

// The books sit as far below the projects as the projects sit below the
// intro. That gap depends on the window height, so it is measured, not fixed.
const sectionGap = () => {
  // lowest edge of anything on the landing screen, and the top of the projects
  const landing = Math.max(...[...document.querySelectorAll(".page *")].map((el) => el.getBoundingClientRect().bottom));
  const projects = document.querySelector(".work .work-grid").getBoundingClientRect().top;
  document.documentElement.style.setProperty("--section-gap", `${Math.max(0, projects - landing)}px`);
};
sectionGap();
addEventListener("resize", sectionGap);
document.fonts.ready.then(sectionGap);
document.querySelector(".art img").addEventListener("load", sectionGap);

// Books read this year, from data.js: title, then author underneath.
const year = new Date().getFullYear();
const shelf = books.find((b) => b.year === year) ?? books[0];
if (shelf) {
  document.querySelector(".books-year").textContent = shelf.year;
  const ol = document.querySelector(".booklist");
  for (const [title, author] of shelf.list) {
    const li = document.createElement("li");
    const t = document.createElement("span");
    t.className = "title";
    t.textContent = title;
    const a = document.createElement("span");
    a.className = "author";
    a.textContent = author;
    li.append(t, a);
    ol.append(li);
  }

  // On phones the list starts with the first few; this opens the rest.
  const more = document.querySelector(".more");
  const label = () => (ol.classList.contains("open") ? "Show fewer" : `Show all ${shelf.list.length}`);
  more.textContent = label();
  more.addEventListener("click", () => {
    const open = ol.classList.toggle("open");
    more.setAttribute("aria-expanded", open);
    more.textContent = label();
    if (!open) ol.scrollIntoView({ block: "start" });
  });
}

// Book suggestions: one field, sent to Formspree, which emails them on.
const form = document.querySelector(".suggest");
const status = form.querySelector(".status");
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = form.elements.book;
  if (!input.value.trim()) {
    input.focus();
    return;
  }
  if (!formspree) {
    status.textContent = "Not connected yet.";
    return;
  }
  const button = form.querySelector("button");
  button.disabled = true;
  status.textContent = "Sending…";
  try {
    const res = await fetch(`https://formspree.io/f/${formspree}`, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new FormData(form),
    });
    if (!res.ok) throw new Error(res.status);
    form.reset();
    status.textContent = "Thank you. It's on my list.";
  } catch {
    status.textContent = "That didn't send. Try again?";
  } finally {
    button.disabled = false;
  }
});
