import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: "com.metis.studio",
  appName: "Metis",
  webDir: "dist",
  backgroundColor: "#0B0D10",
  android: {
    backgroundColor: "#0B0D10",
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: serverUrl
    ? {
        url: serverUrl,
        cleartext: false,
        androidScheme: "https",
        allowNavigation: [
          "*.run.app",
          "*.vercel.app",
          "*.firebaseapp.com",
          "*.googleapis.com",
          "accounts.google.com",
        ],
      }
    : {
        androidScheme: "https",
        allowNavigation: [
          "*.run.app",
          "*.vercel.app",
          "*.firebaseapp.com",
          "*.googleapis.com",
          "accounts.google.com",
        ],
      },
};

export default config;
