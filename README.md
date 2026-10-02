# Alphastar Mobile

Expo mobile app and desktop-compatible local backend for Alphastar Clinic.

## Project structure

```text
alphastar-mobile/
├─ src/
│  ├─ App.tsx
│  └─ lib/
│     ├─ api.ts
│     ├─ cache.ts
│     └─ firebase.ts
├─ assets/
│  ├─ Logo.png
│  ├─ logo2.jpg
│  ├─ googleicon.png
│  ├─ tawk.to.png
│  └─ recovered/
├─ backend/
│  ├─ src/server.js
│  ├─ package.json
│  └─ .env.example
├─ app.json
├─ database.rules.json
├─ index.ts
├─ package.json
└─ tsconfig.json
```

Generated logs are kept out of source control. Old recovery/reference files are stored under `archive/`.

## Run the mobile app

```powershell
npm start
```

## Run the backend

```powershell
npm --prefix backend install
npm --prefix backend start
```

## Google sign-in

The app uses the Google provider enabled in the `alpha-star-clinic-mobile`
Firebase project. Its public Web OAuth client ID is included in `.env.example`
and as a fallback for that project. No Google client secret belongs in the app.
For another Firebase project, set `EXPO_PUBLIC_FIREBASE_PROJECT_ID` and its
`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` before starting or building the app.

After changing `.env`, fully reload the app. Restart Metro with
`npm run start:lan` if an existing session is still using old values.

Google sign-in requires an installed Alphastar native build; Expo Go does not
contain `RNGoogleSignin`. Connect an Android phone with USB debugging enabled
and run `npm run android:build` with the Android SDK and JDK 17 or newer installed.
This builds and installs the Alphastar app with the native Google sign-in
module. Open that app on the phone. `npm run android` only starts Metro and
does not add native modules to an existing installation. After applying a
startup fix, fully reload the app to clear any failed module from Metro's
runtime cache. Set `JAVA_HOME` to the JDK if your default `java` is an older JRE.
For this workstation, use these commands in PowerShell:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\openjdk\jdk-21.0.8'
npm run android:build
```

The Google Cloud Android OAuth client must match package
`com.alphastar.mobile` and the signing SHA-1 of that build. An iOS build also
needs `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and its reversed
`EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME`. Email/password sign-in remains available in
Expo Go.

In Firebase Console, open **Project settings > Your apps > com.alphastar.mobile
> Add fingerprint** and register the SHA-1 of the APK you are testing. To view
the fingerprints of the generated Android build, run
`./gradlew.bat signingReport` from the `android` directory. Development and
release builds may use different signing certificates, so register the
appropriate certificate for each. Enabling the Google provider alone does not
register an Android signing certificate.

For phone connection troubleshooting and hosted booking/queue setup, see [docs/HOSTING_CONNECTION.md](docs/HOSTING_CONNECTION.md).

The desktop app uses:

```text
http://127.0.0.1:4000/api
```

## Connect Tawk.to

Add your Tawk.to Direct Chat Link to `.env`, then restart Expo with a clear cache.

```text
EXPO_PUBLIC_TAWK_DIRECT_CHAT_LINK=https://tawk.to/chat/YOUR_PROPERTY_ID/YOUR_WIDGET_ID
```

You can also set the IDs separately:

```text
EXPO_PUBLIC_TAWK_PROPERTY_ID=YOUR_PROPERTY_ID
EXPO_PUBLIC_TAWK_WIDGET_ID=YOUR_WIDGET_ID
```

To keep Agent Support conversations separate for each patient account, also
configure Tawk Secure Mode and the backend-only `TAWK_API_KEY` as described in
[the patient-session setup guide](docs/TAWK_PATIENT_SESSIONS.md).
