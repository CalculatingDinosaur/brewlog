// Code checks: catches typos and missing imports before anything runs. `npx eslint src tests`
export default [{
  files: ["src/**/*.js", "tests/**/*.js"],
  languageOptions: { ecmaVersion: 2023, sourceType: "module",
    globals: { window: "readonly", document: "readonly", localStorage: "readonly", sessionStorage: "readonly", location: "readonly", history: "readonly",
      navigator: "readonly", fetch: "readonly", URL: "readonly", URLSearchParams: "readonly", Blob: "readonly", DOMParser: "readonly", TextEncoder: "readonly",
      crypto: "readonly", btoa: "readonly", setTimeout: "readonly", clearTimeout: "readonly", setInterval: "readonly", clearInterval: "readonly",
      addEventListener: "readonly", scrollTo: "readonly", structuredClone: "readonly", console: "readonly", getComputedStyle: "readonly", MutationObserver: "readonly", XMLHttpRequest: "readonly" } },
  rules: { "no-undef": "error", "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }], "no-redeclare": "error", "no-dupe-keys": "error", "no-unreachable": "error" },
}];
