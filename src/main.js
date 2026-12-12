import "@fontsource/libre-baskerville/400.css";
import "./style.css";
import { inject } from "@vercel/analytics";
import { running } from "./running.js";

inject();

// "I ran X kilometers this year."
const ran = document.querySelector(".ran");
if (ran && running.year === new Date().getFullYear() && running.km > 0) {
  ran.querySelector(".km").textContent = running.km.toLocaleString("en-US");
  ran.hidden = false;
}
