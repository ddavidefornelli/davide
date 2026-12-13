// Everything on the site lives here. Edit, save, done.

// Books, newest year first. [title, author]
export const books = [
  {
    year: 2026,
    list: [
      ["The Pragmatic Programmer", "David Thomas, Andrew Hunt"],
      ["Architettura dei calcolatori", "Andrew S. Tanenbaum, Todd Austin"],
      ["Sistemi operativi", "Silberschatz, Galvin, Gagne"],
      ["C++: A Beginner's Guide", "Herbert Schildt"],
      ["$100M Leads", "Alex Hormozi"],
      ["Traction", "Gabriel Weinberg, Justin Mares"],
      ["Lean Analytics", "Alistair Croll, Benjamin Yoskovitz"],
      ["Obviously Awesome", "April Dunford"],
      ["Hooked", "Nir Eyal"],
      ["Deep Learning", "Goodfellow, Bengio, Courville"],
      ["Reti di calcolatori e Internet", "James F. Kurose, Keith W. Ross"],
      ["Zero to One", "Peter Thiel, Blake Masters"],
      ["The Mom Test", "Rob Fitzpatrick"],
      ["Theory of Constraints", "Eliyahu M. Goldratt"],
      ["Poor Charlie's Almanack", "Charles T. Munger"],
      ["Smart Brevity", "VandeHei, Allen, Schwartz"],
      ["The Outsiders", "William N. Thorndike Jr."],
      ["The Third Door", "Alex Banayan"],
      ["The Lean Startup", "Eric Ries"],
      ["The Algorithm", "Jon McNeill"],
      ["Titan", "Ron Chernow"],
      ["The Mind of Napoleon", "J. Christopher Herold"],
      ["Focus", "Daniel Goleman"],
      ["Ogilvy on Advertising", "David Ogilvy"],
      ["Influence", "Robert B. Cialdini"],
      ["Endurance", "Alfred Lansing"],
      ["The Hitchhiker's Guide to the Galaxy", "Douglas Adams"],
      ["Emotional Design", "Donald A. Norman"],
      ["Don't Make Me Think, Revisited", "Steve Krug"],
    ],
  },
];

// Where book suggestions go: the ID of your form at formspree.io
// (the part after /f/ in its endpoint, like "xyzabcd").
export const formspree = "maejoeka";

// Runs, newest first. { date: "YYYY-MM-DD", km: number, time: "h:mm:ss", note: "" }
// e.g. { date: "2026-12-07", km: 10.2, time: "52:10", note: "easy, sea front" },
export const runs = [];

// Personal projects. href is optional.
export const projects = [
  ["prune", "a minimal to-do list. 2,000 visitors, 110 sign-ups, nobody stayed. killed it.", "https://prune.win"],
  ["blockshift", "tetris with an ai player that plans every landing and looks one piece ahead.", "https://github.com/ddavidefornelli/jev-tetris"],
  ["walter", "junction 2026 hackathon: an economic trainer you can talk to about your own spending.", "https://github.com/ddavidefornelli/junction-2026"],
  ["a better youtube", "chrome extension that tells low-quality videos from good ones.", "https://github.com/ddavidefornelli/a-better-youtube"],
  ["sudoku", "sudoku in the terminal, written in c.", "https://github.com/ddavidefornelli/sudoku"],
  ["mega tris", "my first react project, and my first git repo.", "https://github.com/ddavidefornelli/megaTris"],
  ["boid flock", "a flocking simulation. it just looks cool.", "https://github.com/ddavidefornelli/bird-flock"],
  ["dotfiles", "linux and neovim configs. i use arch btw.", "https://github.com/ddavidefornelli/dotfiles"],
];

// The three shown on the home page, by name, in this order.
export const selected = ["prune", "blockshift", "walter"];

// Work and study. [place, role, years, href]
export const work = [
  ["Deloitte", "Full Stack Developer", "2026", "https://www.deloitte.com/it"],
];

export const education = [
  ["University of Bari", "BSc Computer Science", "2024 – 2027", "https://www.uniba.it"],
];

// Find me. [label, shown, href]
export const links = [
  ["Email", "fornelli.dv@gmail.com", "mailto:fornelli.dv@gmail.com"],
  ["GitHub", "ddavidefornelli", "https://github.com/ddavidefornelli"],
  ["Résumé", "pdf", "/davide-fornelli.pdf"],
];
