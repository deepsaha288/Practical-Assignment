module.exports = [
    {
        files: ["**/*.js"],
        ignores: ["node_modules/**", "data/**"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "commonjs"
        },
        rules: {
            "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
            "no-console": "off"
        }
    }
];
