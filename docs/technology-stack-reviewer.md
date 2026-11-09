# AlphaStar Technology Stack Reviewer

Prepared November 3, 2026, from the existing website, desktop and mobile source projects. This is a study guide for explaining the implementation, not a security certification or a claim that every feature has been tested on a physical device.

## 1. Quick answer to memorize

>

Short Taglish explanation: **Frontend ang nakikita at ginagamit ng user. Backend ang nagva-validate at nagpoproseso ng requests. Database ang nag-iimbak ng records. Hosting ang nagpapatakbo o naghahatid ng website at server online.**

## 2. Frontend and backend by platform

| Platform | Frontend | Backend / application services | Main purpose |
| --- | --- | --- | --- |
| Website | HTML, CSS, vanilla JavaScript | Static information needs no Express server; built-in human support calls the hosted Node.js/Express API | Clinic information, services, contact links, language switching, support and Android download |
| Desktop | HTML, CSS, JavaScript inside Electron 41 | Local Node.js/Express API; Electron main/preload processes handle desktop functions | Admin/staff/doctor workspace, queue, appointments, SMPE, records, inventory and reports |
| Mobile | React Native 0.86, Expo SDK 57, React and TypeScript | Hosted Node.js 22 / Express 5 API, Firebase services and Firebase Admin SDK on the server | Patient accounts, home-service requests, forms, notifications and support |

Both backend manifests declare Express 5 dependencies. They are separate backend codebases using the same general stack. Do not describe them as one identical server process; a dependency version range is also not proof of the exact installed version.

React Native screens use components such as `View`, `Text` and `TextInput`, with JavaScript/TypeScript style objects. They are not ordinary HTML pages. Electron, in contrast, displays an HTML/CSS interface in a desktop window.

## 3. What each technology does

| Technology | Meaning in AlphaStar |
| --- | --- |
| HTML | Website and desktop page structure |
| CSS | Website and desktop appearance, layout and responsiveness |
| JavaScript | Website/desktop interactions and backend logic |
| TypeScript | Typed mobile application code; helps catch programming mistakes during development |
| React Native | Mobile interface framework |
| Expo | React Native tooling and device-service integrations, including notifications, secure storage and printing |
| Electron | Desktop application framework combining Chromium and Node.js |
| Node.js | Runtime that executes server-side JavaScript |
| Express | Framework for HTTP API routes, middleware and request handling |
| Firebase Admin SDK | Server-side access to Firebase services using privileged server credentials |
| Git / GitHub | Version control and source hosting, not the clinic database |
| Render | Hosting for the published static website and mobile/support API |

## 4. Firebase: do not confuse the services

| Firebase service | Role |
| --- | --- |
| Authentication | User identity, sign-in and identity tokens |
| Realtime Database | Main shared operational records, including appointments, queue entries, medical records, inventory, notifications and native human chat |
| Cloud Firestore | Additional document-based integration, including legacy/compatibility data paths and the patient authenticator security-policy document |
| Storage | File/object storage integration, including patient profile images |

Realtime Database and Firestore are different NoSQL database services. **Do not say Firestore is the only database used by this project.** Authentication is also not the same thing as storing a patient profile.

There are local JSON store/cache and compatibility flows in the backend code. They are not a replacement for the shared Firebase database. Local filesystem persistence must be considered separately when a server is hosted.

## 5. How the applications connect

The following shows the main application API paths, not every authentication/read request:

```text
Website support ----+
                    +--> Hosted Node.js / Express API --> Firebase services
Patient mobile -----+

Desktop interface -----> Local Node.js / Express API --> Firebase services
        |
        +---------------> Electron main/preload bridge --> Desktop OS features
```

Some authentication and authorized reads also use Firebase APIs directly. The desktop and mobile services are configured to share the same clinic Firebase project; separate apps do not automatically mean separate databases.

The phone does not need a direct phone-to-desktop connection to share appointment status. Staff save an authorized update, and the patient application reads the corresponding shared records/notifications.

The desktop local API defaults to `http://127.0.0.1:4100/api`; runtime configuration can override it. The published mobile/support API uses `https://alphastar-mobile.onrender.com/api`. The public website is `https://alphastarkasiglahan.com/`.

## 6. Example: home-service booking

1. The patient selects the service, date and an available slot in the mobile frontend.
2. The app sends an API request with the patient's identity token.
3. The backend checks identity, ownership, allowed actions, current reservations and capacity.
4. Transactional database operations protect the reservation against simultaneous requests.
5. The saved request is pending clinic confirmation; submission is not automatic approval.
6. Authorized staff review and update the appointment in the desktop application.
7. The patient sees the saved status and relevant notifications.

Important defense point: disabling a button or graying out a slot is a frontend convenience. The backend must also enforce the booking rules. For the current home-service flow, the intended capacity is three patients per day across the three booking windows, with one patient per slot.

## 7. Other features and their technologies

- **Live updates:** authenticated Server-Sent Events (SSE) streams and refresh/polling mechanisms. Native chat also polls for messages and typing state. Do not call all of this WebSockets or Socket.IO.
- **Help Bot:** local rule-based topic matching and prepared guidance, with English/Tagalog support. It is not automatically a generative AI or ChatGPT integration.
- **Human Chat:** built-in messaging through AlphaStar's API and Firebase-backed records. Current patient/staff conversations stay inside AlphaStar; Tawk.to code remains for older integrations and compatibility.
- **Notifications:** saved in-app notices and Expo-based push support. Push delivery depends on permission, device tokens, connectivity and service availability.
- **Mobile saved Help Bot conversation:** patient-scoped, encrypted device storage using Expo Crypto, Expo SecureStore and AsyncStorage. This is different from server-saved human-chat messages and is not an automatic cross-device bot-history sync.
- **Email verification/recovery:** server-side email delivery code supports Nodemailer/SMTP and Brevo HTTPS delivery. Actual delivery depends on the configured provider; do not claim every deployment uses Gmail SMTP.
- **Desktop PDF export:** Electron's PDF printing and IPC bridge. Electron Forge packages the desktop app.
- **Android APK build:** the existing Android/Gradle build tooling packages the Expo/React Native application.

## 8. Common oral-defense questions and answers

### 1. What is the frontend of your system?

The website frontend uses HTML, CSS and JavaScript. The desktop uses the same web interface technologies inside Electron. The mobile frontend uses React Native with Expo and TypeScript.

### 2. What is your backend?

Our backend services use Node.js and Express. They expose API routes, validate requests, enforce permissions and booking rules, and access Firebase through server-side integrations.

### 3. Is Electron your backend?

Electron is primarily our desktop application framework. Its main process provides local desktop functions, but the business API is a separate Node.js/Express service. The renderer, preload bridge and main process have different responsibilities.

### 4. What database do you use?

Firebase Realtime Database is the main shared operational database. The code also integrates Cloud Firestore for specific document/compatibility and security-policy paths. Firebase Authentication handles identity, and Firebase Storage handles supported file storage.

### 5. Why use Node.js and Express?

They let us implement HTTP APIs and server-side validation in JavaScript. This fits our JavaScript/TypeScript-based applications and provides a central place for enforcing business rules.

### 6. Why use React Native and Expo?

React Native provides the mobile UI framework. Expo supplies development/build tooling and supported device integrations. Our published mobile artifact is an Android APK; an iOS configuration alone does not prove that an iOS app was released or tested.

### 7. How do desktop and mobile share data?

They access the clinic's shared Firebase services through their authorized API/data paths. Desktop staff updates can therefore become visible to the patient's mobile app without a direct device-to-device connection.

### 8. How do you prevent double booking?

The frontend displays availability, but the backend rechecks the saved state and uses transactional reservation operations. This matters because two patients can attempt to select the same slot at the same time.

### 9. Is hiding an admin button enough for security?

No. Hiding controls improves usability, but the backend must verify the authenticated user's role, ownership and permission. Database access rules protect relevant direct-client paths; privileged Admin SDK operations require server-side authorization checks.

### 10. Is your chatbot AI?

Our Help Bot is a rule-based assistant that matches supported topics and returns prepared guidance. Human Chat is a separate feature where authorized clinic staff reply. We should not describe either as an OpenAI/ChatGPT integration without an actual model integration.

### 11. Is Firebase the same as Render?

No. Firebase provides identity, database and storage services. Render hosts the website/static files and the hosted Node.js application. GitHub stores version-controlled source code.

### 12. Does every component run online?

No. The public site and mobile API are hosted, but the desktop supports a locally running API. Some mobile data is cached or encrypted on the device. Shared updates, booking validation and human chat require the relevant network/backend services.

## 9. Claims to avoid

- Do not say the website or Electron UI uses React just because the mobile app does.
- Do not describe React Native styling as browser CSS.
- Do not call the current stack PHP/MySQL or MongoDB without identifying an actual active integration; old files or examples are not proof of the deployed stack.
- Do not say every backend is hosted on Render; distinguish the desktop local API.
- Do not say the Help Bot is generative AI, all current support uses Tawk.to, or all live updates use WebSockets.
- Do not promise that local bot history is synchronized across phones or that every push notification is delivered.
- Do not claim complete offline operation, production security certification, or medical/regulatory compliance from the technology choices alone.
- Never include passwords, PINs, OTPs, service-account keys, private environment values or real patient information in a defense example.

## 10. Source evidence for your reviewer

These are the inspected project files, not assumptions based only on screenshots:

- Mobile: `alphastar-mobile/package.json`, `app.json`, `src/App.tsx`, `src/lib/api.ts`, `src/lib/booking.ts`, `src/lib/patientDrafts.ts`, `src/components/StaffChat.tsx` and `docs/native-staff-chat.md`.
- Hosted mobile/support API: `alphastar-mobile/backend/package.json`, `backend/src/server.js`, `backend/src/scheduling-routes.js`, `backend/src/native-chat.js`, `backend/src/patient-authenticator.js` and `backend/src/appointment-push.js`.
- Desktop: `alphastar-desktop/package.json`, `main.js`, `preload.js`, `forge.config.js`, `src/js/firebase-service.js`, `src/js/live-sync.js`, `src/js/firestore-appointments.js` and `docs/PROJECT_STRUCTURE.md`.
- Desktop API: `alphastar-desktop/backend/package.json`, `backend/src/server.js`, `backend/src/sync-routes.js` and `backend/README.md`.
- Website: `alphastar-web/index.html`, `assets/css/`, `assets/js/site-config.js`, `assets/js/clinic-assistant.js` and `assets/js/human-chat.js`.
- Hosting/release evidence: `alphastar-mobile/docs/release-1.0.72.md` and `alphastar-web/docs/android-release-1.0.72.md`.
