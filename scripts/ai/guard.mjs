// Copilot preToolUse hook. Stops common accidents by an agent.
// This is a safety net, not a security boundary: a shell command can be
// written in many ways. Branch rules and CI are the real controls.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SHELL_TOOL = /^(bash|powershell|shell|execute|run_?in_?terminal|execute\/runInTerminal)$/i;
const SECRET_FILE =
  /(^|[\s"'=/\\:<])(\.env(?!\.(example|sample|template)\b)(\.[\w-]+)*|id_(rsa|ed25519|ecdsa)|[\w.-]+\.(pem|pfx|p12))(?=$|[\s"';|&)<>])/i;

const SHELL_RULES = [
  [/\bgit\b.*\bpush\b.*(\s--force(?!-with-lease)\b|\s-[a-z]*f[a-z]*\b|\s\+\S)/i, "Force-pushing is not allowed."],
  [/\bgit\b.*\bpush\b.*[\s:/](main|master)(\s|$|["'])/i, "Push to a branch and open a PR instead."],
  [/\bgit\b.*\b(commit|push)\b.*\s--no-verify\b/i, "Do not skip git hooks."],
  [/\bgit\b.*\breset\b.*\s--hard\b/i, "A hard reset can lose work. Ask the engineer to run it."],
  [/\bgit\b.*\bclean\b.*\s-[a-z]*f/i, "git clean can lose work. Ask the engineer to run it."],
  [/\bgh\s+pr\s+merge\b/i, "A person merges PRs."],
  [/\bgh\s+pr\s+review\b.*(\s--approve\b|\s-a\b)/i, "A person approves PRs."],
  [/\bgh\s+(secret|repo\s+delete|ruleset)\b/i, "Repository settings and secrets are for people only."],
  [/\brm\s+(-\S+\s+)*-\S*r\S*\s+(-\S+\s+)*["']?(\/|~|\$HOME|\.|\.\.|\*)\/?\*?["']?(\s|$)/i, "This delete is too broad."],
];
const WHOLE_COMMAND_RULES = [
  [/\b(curl|wget)\b[^;\n]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/i, "Do not pipe a download into a shell."],
];

function strings(value) {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

/** Returns the reason to block, or null to let normal permissions apply. */
export function evaluate(payload) {
  const tool = payload.toolName ?? payload.tool_name ?? "";
  let args = payload.toolArgs ?? payload.tool_input ?? {};
  if (typeof args === "string") {
    try {
      args = JSON.parse(args);
    } catch {
      args = { command: args };
    }
  }

  if (SHELL_TOOL.test(tool)) {
    const commands = args?.command !== undefined ? strings(args.command) : strings(args);
    for (const command of commands) {
      for (const [rule, reason] of WHOLE_COMMAND_RULES) if (rule.test(command)) return reason;
      if (SECRET_FILE.test(command)) return "Secret files are off limits to the agent.";
      for (const part of command.split(/&&|\|\||[;\n|]/)) {
        for (const [rule, reason] of SHELL_RULES) if (rule.test(part)) return reason;
      }
    }
    return null;
  }

  const paths = Object.entries(args ?? {})
    .filter(([key]) => /^(path|file_?path|files?|uri)$/i.test(key))
    .flatMap(([, value]) => strings(value));
  return paths.some((p) => SECRET_FILE.test(p)) ? "Secret files are off limits to the agent." : null;
}

function deny(reason) {
  // Copilot reads the top-level fields; VS Code's local harness reads the nested
  // ones. Both treat exit code 2 as a block.
  const decision = { permissionDecision: "deny", permissionDecisionReason: reason };
  console.log(
    JSON.stringify({ ...decision, hookSpecificOutput: { hookEventName: "PreToolUse", ...decision } }),
  );
  console.error(reason);
  process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const reason = evaluate(JSON.parse(readFileSync(0, "utf8")));
    if (reason) deny(reason);
  } catch {
    deny("The guard hook could not read the tool call, so it was blocked.");
  }
}
