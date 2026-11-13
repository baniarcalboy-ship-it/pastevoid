import hljs from "highlight.js/lib/core";
import lua from "highlight.js/lib/languages/lua";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import json from "highlight.js/lib/languages/json";
import xml from "highlight.js/lib/languages/xml";
import css from "highlight.js/lib/languages/css";
import bash from "highlight.js/lib/languages/bash";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import java from "highlight.js/lib/languages/java";
import go from "highlight.js/lib/languages/go";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import yaml from "highlight.js/lib/languages/yaml";
import markdown from "highlight.js/lib/languages/markdown";
import php from "highlight.js/lib/languages/php";
import ruby from "highlight.js/lib/languages/ruby";
import kotlin from "highlight.js/lib/languages/kotlin";
import swift from "highlight.js/lib/languages/swift";
import ini from "highlight.js/lib/languages/ini";
import diff from "highlight.js/lib/languages/diff";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import powershell from "highlight.js/lib/languages/powershell";
import scss from "highlight.js/lib/languages/scss";
import graphql from "highlight.js/lib/languages/graphql";
import dart from "highlight.js/lib/languages/dart";

const langs = {
  lua,
  javascript,
  typescript,
  python,
  json,
  xml,
  css,
  bash,
  cpp,
  csharp,
  java,
  go,
  rust,
  sql,
  yaml,
  markdown,
};
for (const [name, def] of Object.entries(langs)) hljs.registerLanguage(name, def);
hljs.registerAliases(["luau", "roblox"], { languageName: "lua" });
hljs.registerAliases(["js", "node"], { languageName: "javascript" });
hljs.registerAliases(["ts"], { languageName: "typescript" });
hljs.registerAliases(["py"], { languageName: "python" });
hljs.registerAliases(["html", "svg"], { languageName: "xml" });
hljs.registerAliases(["sh", "shell"], { languageName: "bash" });
hljs.registerAliases(["cs", "c#"], { languageName: "csharp" });
hljs.registerAliases(["c", "c++"], { languageName: "cpp" });
hljs.registerAliases(["md"], { languageName: "markdown" });
hljs.registerAliases(["yml"], { languageName: "yaml" });
hljs.registerAliases(["toml"], { languageName: "ini" });
hljs.registerAliases(["rb"], { languageName: "ruby" });
hljs.registerAliases(["kt"], { languageName: "kotlin" });
hljs.registerAliases(["ps1", "ps"], { languageName: "powershell" });
hljs.registerAliases(["docker"], { languageName: "dockerfile" });
hljs.registerAliases(["patch"], { languageName: "diff" });
hljs.registerAliases(["jsx"], { languageName: "javascript" });
hljs.registerAliases(["tsx"], { languageName: "typescript" });

export const LANGUAGE_OPTIONS = [
  "plain",
  "lua",
  "luau",
  "javascript",
  "typescript",
  "python",
  "json",
  "html",
  "css",
  "scss",
  "bash",
  "powershell",
  "cpp",
  "csharp",
  "java",
  "kotlin",
  "swift",
  "dart",
  "go",
  "rust",
  "php",
  "ruby",
  "sql",
  "graphql",
  "yaml",
  "toml",
  "ini",
  "markdown",
  "diff",
  "dockerfile",
];

/** Guess a language from a file name, for files opened into the editor. */
export function languageFromFilename(name: string): string | null {
  const lower = name.toLowerCase();
  if (lower === "dockerfile") return "dockerfile";
  const ext = lower.split(".").pop() ?? "";
  const map: Record<string, string> = {
    lua: "lua",
    luau: "luau",
    js: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    jsx: "javascript",
    ts: "typescript",
    tsx: "typescript",
    py: "python",
    json: "json",
    html: "html",
    htm: "html",
    xml: "html",
    svg: "html",
    css: "css",
    scss: "scss",
    sh: "bash",
    bash: "bash",
    ps1: "powershell",
    c: "cpp",
    h: "cpp",
    cpp: "cpp",
    hpp: "cpp",
    cs: "csharp",
    java: "java",
    kt: "kotlin",
    swift: "swift",
    dart: "dart",
    go: "go",
    rs: "rust",
    php: "php",
    rb: "ruby",
    sql: "sql",
    graphql: "graphql",
    gql: "graphql",
    yml: "yaml",
    yaml: "yaml",
    toml: "toml",
    ini: "ini",
    cfg: "ini",
    md: "markdown",
    diff: "diff",
    patch: "diff",
    txt: "plain",
    log: "plain",
  };
  return map[ext] ?? null;
}

const HIGHLIGHT_LIMIT = 200_000;
const AUTO_LIMIT = 40_000;

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Returns escaped HTML. highlight.js escapes all user content it emits. */
export function highlight(
  code: string,
  language: string | null,
): { html: string; language: string } {
  if (code.length > HIGHLIGHT_LIMIT)
    return { html: escapeHtml(code), language: language ?? "plain" };
  if (language && language !== "plain" && hljs.getLanguage(language)) {
    const r = hljs.highlight(code, { language, ignoreIllegals: true });
    return { html: r.value, language: hljs.getLanguage(language)?.name?.toLowerCase() ?? language };
  }
  if (!language && code.length <= AUTO_LIMIT) {
    const r = hljs.highlightAuto(code);
    if (r.relevance >= 5 && r.language) return { html: r.value, language: r.language };
  }
  return { html: escapeHtml(code), language: language ?? "plain" };
}
