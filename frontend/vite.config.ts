import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const previewHost = process.env.ZENITH_PREVIEW_HOST?.trim();
const upstream = process.env.ZENITH_API_TARGET ?? "http://127.0.0.1:3001";
const address = {
  host: previewHost ? "0.0.0.0" : "127.0.0.1",
  port: 3000,
  strictPort: true,
};
const allowedHosts = previewHost ? [previewHost] : [];

export default defineConfig({
  plugins: [react()],
  server: { ...address, allowedHosts, proxy: { "/api": { target: upstream } } },
  preview: {
    ...address,
    allowedHosts,
    proxy: { "/api": { target: upstream } },
  },
});
