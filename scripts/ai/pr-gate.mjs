// Checks a pull request against the risk tiers in docs/DELIVERY.md.
// No dependencies. Run by .github/workflows/pr-gate.yml.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const EXEMPT_AUTHORS = new Set(["dependabot[bot]"]);

// Supports **, * and ?. A leading globstar also matches the repo root.
export function globToRegExp(glob) {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (glob.startsWith("**/", i)) {
      out += "(?:.*/)?";
      i += 2;
    } else if (glob.startsWith("**", i)) {
      out += ".*";
      i += 1;
    } else if (c === "*") out += "[^/]*";
    else if (c === "?") out += "[^/]";
    else out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`, "i");
}

const matchesAny = (path, globs) => globs.some((g) => globToRegExp(g).test(path));

/** Returns a map of lower-case "## heading" to its text, without HTML comments. */
export function parseSections(body) {
  const clean = (body ?? "").replace(/\r/g, "").replace(/<!--[\s\S]*?-->/g, "");
  const sections = {};
  let current = null;
  for (const line of clean.split("\n")) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      current = heading[1].toLowerCase();
      sections[current] = "";
    } else if (current) sections[current] += `${line}\n`;
  }
  for (const key of Object.keys(sections)) sections[key] = sections[key].trim();
  return sections;
}

export function checkPullRequest({ author, body, files, config }) {
  if (EXEMPT_AUTHORS.has(author)) return { tier: null, errors: [] };

  const errors = [];
  const sections = parseSections(body);
  const need = (name, minLength = 15) => {
    if ((sections[name] ?? "").length < minLength) {
      errors.push(`Fill in the "## ${name}" section.`);
    }
  };

  const tierMatch = (sections["risk tier"] ?? "").match(/^(?:tier\s*)?([123])\.?$/i);
  const tier = tierMatch ? Number(tierMatch[1]) : null;
  if (!tier) errors.push('Put a single number, 1, 2 or 3, under "## Risk tier".');

  const sensitive = files
    .flatMap((f) => [f.filename, f.previous_filename].filter(Boolean))
    .filter((p) => matchesAny(p, config.tier3Paths));
  if (tier && tier < 3 && sensitive.length) {
    errors.push(`These paths require tier 3: ${[...new Set(sensitive)].slice(0, 10).join(", ")}`);
  }

  const changed = files
    .filter((f) => !matchesAny(f.filename, config.ignoreForSize))
    .reduce((sum, f) => sum + (f.changes ?? 0), 0);
  if (tier === 1 && changed > config.tier1MaxChangedLines) {
    errors.push(
      `Tier 1 allows ${config.tier1MaxChangedLines} changed lines; this has ${changed}. Use tier 2 or split it.`,
    );
  }

  need("what and why");
  need("how it was verified");
  if (tier >= 2) {
    need("riskiest part, in my own words", 40);
    if (!/#\d+|https?:\/\/\S+/.test(sections["ticket or spec"] ?? "")) {
      errors.push('Link the ticket or spec (#123 or a URL) under "## Ticket or spec".');
    }
  }
  if (tier === 3) need("security, rollout and rollback", 40);

  return { tier, errors };
}

async function listFiles(pr) {
  const files = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${pr.url}/files?per_page=100&page=${page}`, {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      },
    });
    if (!res.ok) throw new Error(`GitHub API returned ${res.status} when listing files`);
    const batch = await res.json();
    files.push(...batch);
    if (batch.length < 100) break;
  }
  if (files.length < pr.changed_files) {
    throw new Error(`Only ${files.length} of ${pr.changed_files} files could be checked. Split this PR.`);
  }
  return files;
}

async function main() {
  const { pull_request: pr } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const config = JSON.parse(readFileSync(".github/ai-risk.json", "utf8"));
  const { tier, errors } = checkPullRequest({
    author: pr.user.login,
    body: pr.body,
    files: await listFiles(pr),
    config,
  });
  if (errors.length) {
    for (const e of errors) console.log(`::error::${e}`);
    process.exit(1);
  }
  console.log(tier ? `PR gate passed at tier ${tier}.` : "PR gate skipped for an exempt bot.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.log(`::error::${e.message}`);
    process.exit(1);
  });
}
