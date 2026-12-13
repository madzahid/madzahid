// Generates the GitHub Stats cards for the profile README.
// Runs in GitHub Actions with the repo's own GITHUB_TOKEN, so it never
// depends on a public stats service (and its rate limits).
import { writeFile, mkdir } from "node:fs/promises";

const USER = process.env.STATS_USER || "madzahid";
const TOKEN = process.env.GITHUB_TOKEN;
const OUT = process.env.STATS_OUT || "stats";
const MOCK = process.env.STATS_MOCK; // path to JSON, for local testing only

const C = { bg: "#0D1117", title: "#F97316", icon: "#F97316", text: "#C9D1D9", muted: "#8B949E" };

async function gh(path) {
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "profile-stats-generator",
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

async function collect() {
  const user = await gh(`users/${USER}`);
  const repos = [];
  for (let page = 1; ; page++) {
    const batch = await gh(`users/${USER}/repos?type=owner&per_page=100&page=${page}`);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const own = repos.filter((r) => !r.fork && !r.archived);
  const stars = repos.filter((r) => !r.fork).reduce((s, r) => s + r.stargazers_count, 0);

  const langs = {};
  for (const r of own) {
    const l = await gh(`repos/${r.full_name}/languages`);
    for (const [name, bytes] of Object.entries(l)) langs[name] = (langs[name] || 0) + bytes;
  }

  const count = async (q) => (await gh(`search/${q}`)).total_count;
  const commits = await count(`commits?q=author:${USER}&per_page=1`);
  const prs = await count(`issues?q=author:${USER}+type:pr&per_page=1`);
  const issues = await count(`issues?q=author:${USER}+type:issue&per_page=1`);
  const contributedTo = new Set(
    (await gh(`search/issues?q=author:${USER}+type:pr+-user:${USER}&per_page=100`)).items.map((i) =>
      i.repository_url.split("/").slice(-2).join("/")
    )
  ).size;

  return {
    name: user.name || USER,
    stars, commits, prs, issues, contributedTo,
    repos: own.length, followers: user.followers, langs,
  };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(n));
const FONT = `font-family="'Segoe UI', Ubuntu, 'Helvetica Neue', Sans-Serif"`;

// Octicons (MIT) paths, 16x16
const ICONS = {
  star: "M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z",
  commit: "M11.93 8.5a4.002 4.002 0 0 1-7.86 0H.75a.75.75 0 0 1 0-1.5h3.32a4.002 4.002 0 0 1 7.86 0h3.32a.75.75 0 0 1 0 1.5Zm-1.43-.75a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z",
  pr: "M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z",
  issue: "M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z",
  repo: "M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z",
  people: "M2 5.5a3.5 3.5 0 1 1 5.898 2.549 5.508 5.508 0 0 1 3.034 4.084.75.75 0 1 1-1.482.235 4 4 0 0 0-7.9 0 .75.75 0 0 1-1.482-.236A5.507 5.507 0 0 1 3.102 8.05 3.493 3.493 0 0 1 2 5.5ZM11 4a3.001 3.001 0 0 1 2.22 5.018 5.01 5.01 0 0 1 2.56 3.012.749.749 0 0 1-.885.954.752.752 0 0 1-.549-.514 3.507 3.507 0 0 0-2.522-2.372.75.75 0 0 1-.574-.73v-.352a.75.75 0 0 1 .416-.672A1.5 1.5 0 0 0 11 5.5.75.75 0 0 1 11 4Zm-5.5-.5a2 2 0 1 0-.001 3.999A2 2 0 0 0 5.5 3.5Z",
};

function statsCard(d) {
  const rows = [
    ["star", "Total Stars", d.stars],
    ["commit", "Total Commits", d.commits],
    ["pr", "Total PRs", d.prs],
    ["issue", "Total Issues", d.issues],
    ["repo", "Public Repos", d.repos],
    ["people", "Contributed to", d.contributedTo],
  ];
  const W = 467, H = 195;
  const body = rows
    .map(([icon, label, val], i) => {
      const y = 70 + i * 22;
      return `<g transform="translate(25,${y - 13})"><svg viewBox="0 0 16 16" width="16" height="16"><path fill="${C.icon}" fill-rule="evenodd" d="${ICONS[icon]}"/></svg></g>
  <text x="50" y="${y}" fill="${C.text}" font-size="14" font-weight="600" ${FONT}>${label}:</text>
  <text x="${W - 25}" y="${y}" fill="${C.text}" font-size="14" font-weight="700" text-anchor="end" ${FONT}>${fmt(val)}</text>`;
    })
    .join("\n  ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(d.name)}'s GitHub Stats">
  <rect x="0.5" y="0.5" rx="4.5" width="${W - 1}" height="${H - 1}" fill="${C.bg}"/>
  <text x="25" y="35" fill="${C.title}" font-size="18" font-weight="600" ${FONT}>${esc(d.name)}'s GitHub Stats</text>
  ${body}
</svg>
`;
}

// GitHub's linguist colours for common languages; others get a neutral grey.
const LANG_COLORS = {
  TypeScript: "#3178c6", JavaScript: "#f1e05a", Python: "#3572A5", PHP: "#4F5D95", Shell: "#89e051",
  HTML: "#e34c26", CSS: "#563d7c", SCSS: "#c6538c", Astro: "#ff5a03", Vue: "#41b883", Go: "#00ADD8",
  Rust: "#dea584", C: "#555555", "C++": "#f34b7d", Java: "#b07219", Ruby: "#701516", Dockerfile: "#384d54",
  Hack: "#878787", Twig: "#c1d026", Blade: "#f7523f", Less: "#1d365d", MDX: "#fcb32c", Svelte: "#ff3e00",
};

function langsCard(d) {
  const total = Object.values(d.langs).reduce((a, b) => a + b, 0) || 1;
  const top = Object.entries(d.langs).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const W = 350, barW = W - 50, rowsN = Math.ceil(top.length / 2), H = 90 + rowsN * 25;
  let x = 25;
  const bar = top
    .map(([name, bytes]) => {
      const w = Math.max((bytes / total) * barW, 0);
      const r = `<rect x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="8" fill="${LANG_COLORS[name] || C.muted}"/>`;
      x += w;
      return r;
    })
    .join("");
  const items = top
    .map(([name, bytes], i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const tx = 25 + col * 150, ty = 85 + row * 25;
      const pct = ((bytes / total) * 100).toFixed(2);
      return `<circle cx="${tx + 5}" cy="${ty - 4}" r="5" fill="${LANG_COLORS[name] || C.muted}"/>
  <text x="${tx + 15}" y="${ty}" fill="${C.text}" font-size="11" font-weight="400" ${FONT}>${esc(name)} ${pct}%</text>`;
    })
    .join("\n  ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Most used languages">
  <rect x="0.5" y="0.5" rx="4.5" width="${W - 1}" height="${H - 1}" fill="${C.bg}"/>
  <text x="25" y="35" fill="${C.title}" font-size="18" font-weight="600" ${FONT}>Most Used Languages</text>
  <clipPath id="bar"><rect x="25" y="0" width="${barW}" height="8" rx="5"/></clipPath>
  <g transform="translate(0,52)"><g clip-path="url(#bar)">${bar}</g></g>
  ${items}
</svg>
`;
}

const data = MOCK ? JSON.parse(await (await import("node:fs/promises")).readFile(MOCK, "utf8")) : await collect();
await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/overview.svg`, statsCard(data));
await writeFile(`${OUT}/languages.svg`, langsCard(data));
console.log("Wrote", `${OUT}/overview.svg`, `${OUT}/languages.svg`, JSON.stringify({ ...data, langs: Object.keys(data.langs).length + " languages" }));
