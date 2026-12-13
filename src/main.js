import "@fontsource/libre-baskerville/400.css";
import "./style.css";
import { inject } from "@vercel/analytics";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { running } from "./running.js";
import { projects, selected } from "./data.js";
import { waves } from "./waves.js";

inject();

// Smooth, gliding scroll for the wheel and trackpad; touch keeps the phone's own
// scrolling. Off for people who ask for less motion.
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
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
