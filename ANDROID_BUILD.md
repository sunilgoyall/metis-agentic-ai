# Building the Metis Android APK (v2.1)

This project includes both **Progressive Web App (PWA)** support for immediate installation on Android and a complete **Capacitor native Android Studio project** (`/android`) with native Android bridges for **all Metis workspaces** — including **Dialogue**, **Email/Username/OTP Auth & Guest Mode**, **Resume Studio**, **Document Studio**, **Music Studio**, **Medical Assistance**, **Live Voice**, **Live Translate**, **Agent & Memory**, **Deep Research**, and **Image/Video/Audio Studios**.

## What Is Enabled Natively in the Android APK

- **Full-module API connectivity & CORS**: All `/api/*` routes (including `/api/resume`, `/api/documents`, `/api/music`, `/api/medical`, and `/api/live`) support Capacitor `https://localhost` CORS and work against both Cloud Run and Vercel deployments.
- **In-App Backend Server Switcher**: Tap the **Server** button in the Android app header at any time to switch between your Vercel deployment, Cloud Run URL, or custom backend and verify `/api/health` without rebuilding the APK.
- **Native File Downloads & Share (`MetisAndroidBridge`)**: Exported Resume PDFs/DOCX/TXT, Document Studio PPTX/DOCX/XLSX/PDFs, Music Studio WAV/MIDI tracks, Medical PDFs, and generated media save directly to `Downloads/Metis/` and open Android's native Open/Share sheet via `FileProvider`.
- **Native Android Printing**: Printing from Resume Studio opens Android's native `PrintManager`.
- **Microphone & Camera Permissions**: Runtime `RECORD_AUDIO` and `CAMERA` permissions are wired for Live Voice, Live Translate, Music Studio, Medical Camera, and file uploads.

## 1. Build the APK via GitHub Actions (No Local Android Studio Needed)

1. Push this project to a GitHub repository.
2. Open the **Actions** tab and run the **Build Android APK** workflow.
3. Optionally enter your deployed Metis backend URL (for example, your Vercel URL) in `api_base_url`.
4. Download `metis-android-apk` (`app-debug.apk`) from the workflow run artifacts and install it on your Android device.

## 2. Build the APK Locally (Android Studio / Gradle)

Requirements: **Node.js 22+**, **JDK 21**, and the **Android SDK** (via Android Studio).

```bash
# Point the APK at your deployed Metis backend API (Vercel or Cloud Run)
export VITE_API_BASE_URL="https://your-deployed-metis-url"

# Build web assets, sync Capacitor, and compile the debug APK
npm run android:apk
```

The generated APK will be located at:
`android/app/build/outputs/apk/debug/app-debug.apk`

To update the downloadable APK served by the web app after compiling locally:

```bash
cp android/app/build/outputs/apk/debug/app-debug.apk public/downloads/metis-android.apk
```

## 3. Install Directly on Android Now (PWA / WebAPK)

1. Open your deployed Metis URL in **Chrome on Android**.
2. Tap **Install App** in the Metis header (or **Chrome Menu -> Install app**).
3. Chrome installs Metis as a full-screen standalone app on your Android home screen with every feature synced automatically.
