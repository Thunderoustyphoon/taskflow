import js from "@eslint/js";
import pluginN from "eslint-plugin-n";

export default [
  js.configs.recommended,
  {
    plugins: { n: pluginN },
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        process:      "readonly",
        console:      "readonly",
        Buffer:       "readonly",
        setTimeout:   "readonly",
        clearTimeout: "readonly",
        setInterval:  "readonly",
        clearInterval:"readonly",
        URL:          "readonly",
        URLSearchParams: "readonly",
      },
    },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-undef":       "error",
      "no-console":     "off",
      "eqeqeq":         ["error", "always"],
      // Node.js specific
      "n/no-process-exit": "off", // we use process.exit intentionally
    },
    ignores: ["node_modules/**", "coverage/**"],
  },
];
