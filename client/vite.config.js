import { execSync } from "node:child_process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Tags each build for Pulse (index.html), so its charts can mark deploys.
process.env.VITE_RELEASE ||= (() => {
    try {
        return execSync("git rev-parse --short HEAD").toString().trim();
    } catch {
        return "dev";
    }
})();

export default defineConfig({
    plugins: [react()],
    server: {
        // In development the API runs separately (npm run dev:server).
        proxy: { "/api": "http://localhost:4000" }
    }
});
