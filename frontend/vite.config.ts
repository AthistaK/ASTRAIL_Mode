import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backendErrorHandler = (proxy: {
  on: (event: string, listener: (err: Error, req: unknown, res: {
    headersSent?: boolean;
    writeHead: (code: number, headers: Record<string, string>) => void;
    end: (body: string) => void;
  }) => void) => void;
}) => {
  proxy.on("error", (_err, _req, res) => {
    if (!res.headersSent) {
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          detail:
            "Unable to reach the FOG MODE server. Please make sure the backend is running on port 8000 and try again.",
        })
      );
    }
  });
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        configure: backendErrorHandler,
      },
      "/health": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        configure: backendErrorHandler,
      },
    },
  },
});
