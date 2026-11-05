export type LegalNoticeSection = {
  id: string;
  title: string;
  body: string;
  bullets?: readonly string[];
  links?: readonly { label: string; url: string }[];
};
export type PatientLegalNotice = {
  title: string;
  brandTitle: string;
  introduction: string;
  updatedAt: string;
  sections: readonly LegalNoticeSection[];
};

// Update this date only when the notice changes, not every time the app opens.
// Clinic review is required before release. See docs/patient-legal-notices.md.
export const LEGAL_NOTICES_UPDATED = "November 2, 2026";
const clinicEmail = { label: "Email Alphastar Clinic", url: "mailto:info@alphastarlabclinic.com" };

export const privacyPolicyNotice: PatientLegalNotice = {
  title: "Privacy Policy",
  brandTitle: "Alphastar\u00a0Privacy\nPolicy",
  introduction: "This notice explains what Alphastar Mobile handles, why it is needed, and how you can ask about your information. It covers your patient account, home-service requests, SMAPE and MAPE forms, saved drafts, security settings, and support.",
  updatedAt: LEGAL_NOTICES_UPDATED,
  sections: [
    {
      id: "scope", title: "Who this notice is for",
      body: "This notice is for patients using Alphastar Mobile with Alphastar Laboratory & Multi-Specialty Clinic. Your personal and medical information is intended for your account and authorized clinic personnel, not other patients. This app notice does not replace any consent or information given to you for clinical care.",
    },
    {
      id: "information", title: "Information the app handles",
      body: "The information depends on the features you use:",
      bullets: [
        "Account details: your name, email, contact number, sign-in provider, and account identifier. A profile image may also be associated with your account.",
        "Profile and home-service details: your address, selected service, preferred date and time, notes, and appointment status or history.",
        "Other clinic-linked records returned for your account, such as queue status or payment records, when present.",
        "SMAPE and MAPE information: patient details, school/guardian or company/emergency-contact details, medical history, examination answers, vital signs, submission dates, and clinic review status or remarks.",
        "Security information: sign-in sessions, protected PIN verification records, email-verification steps, and security-request status.",
        "Service notifications, locally saved form drafts, and the information you choose to send to clinic support.",
      ],
    },
    {
      id: "purposes", title: "Why this information is used",
      body: "The app uses information to identify your patient account, keep your details up to date, coordinate home-service requests, show your appointment and SMAPE or MAPE status, support clinic review, send service notices or verification emails, and help protect account access. Health information requires an appropriate legal basis, such as specific consent or another basis allowed by Philippine law. Reading this policy is not blanket consent for every use of your data.",
    },
    {
      id: "access", title: "Who may access your information",
      body: "Authorized clinic staff and administrators may access information needed for their clinic duties. Technical providers process information needed to run the related app feature. Disclosure may also be required by a valid legal obligation. Ask the clinic about a particular disclosure or who has access to a specific record.",
    },
    {
      id: "providers", title: "Services that help the app work",
      body: "The app uses Google/Firebase for authentication, patient data, and uploaded files, and the clinic backend hosted on Render for supported account and appointment operations. Email providers deliver account-verification messages. Address lists come from PSGC Cloud; those requests retrieve location lists rather than send your full home address. Built-in staff messaging uses the Alphastar Firebase/Render backend. Previous Tawk.to conversations remain separate. These providers may process connection details and data needed for their service, including outside the Philippines. Opening an external website, email app, or support channel is also subject to that service's privacy practices.",
      links: [
        { label: "Firebase privacy information", url: "https://firebase.google.com/support/privacy" },
        { label: "tawk.to Privacy Policy", url: "https://www.tawk.to/privacy-policy/" },
      ],
    },
    {
      id: "drafts", title: "Saved forms and device storage",
      body: "Unfinished SMAPE, MAPE, booking, reschedule, and profile forms can be saved as drafts on this device. A draft is not a submitted record or a confirmed appointment. On supported Android devices, persisted drafts are encrypted. Draft recovery has a seven-day window; expired saved drafts are rejected when read. Storage failures, clearing app data, or reinstalling can prevent recovery. The app also keeps patient-data caches and navigation information to help pages reopen. Not every cached copy uses the draft encryption layer. Protect your phone and sign out on shared devices.",
    },
    {
      id: "security", title: "Login, PIN, and email verification",
      body: "You can sign in with email/password or Google. Google manages the Google account password; the app's Change Password flow is for email/password accounts. Account PINs use protected verification records rather than readable PIN values. The app normally locks after ten minutes of inactivity and returns to Home after a successful PIN unlock. Briefly switching apps should keep your current page. These safeguards reduce risk but cannot guarantee that a device or online service is always secure. Never share your PIN, password, or email code.",
    },
    {
      id: "chat", title: "Chat With Us and Staff Support",
      body: "The Help Bot uses built-in guides, not a generative AI service. It can use the account information supplied to the chat for supported status features. On supported Android devices, messages, timestamps, English/Tagalog choices, feedback and unfinished chat drafts are saved encrypted on this device, separately for each patient account. Saved chat has no automatic expiry and remains after logout so the same patient can resume after signing in again. Closing chat or a storage error does not clear the conversation. Clearing app data, reinstalling the app or losing the device encryption key may prevent recovery. Chat is not backed up or synchronized to another device by this feature. Storage failure or unsupported web storage is shown in the chat rather than falling back to a plaintext transcript. Feedback is not automatically sent to clinic staff. Prepare a Support Message makes a draft for your review; it does not send it. My Schedule can prepare a message using loaded home-service details and the booking reference. If you choose Chat with staff, your account name, email and patient identifier are shared with authorized clinic staff inside Alphastar. Your booking reference and Help Bot transcript are not automatically shared. Staff messages are saved on the clinic backend and can be resumed after signing in to the same patient account. Older messages remain available through Earlier messages. Removing a notification does not delete staff conversations. Staff availability and delivery depend on connectivity. Agent conversations are not copied into this local Help Bot history. Do not post passwords, PINs, email codes, or unnecessary medical information in chat.",
    },
    {
      id: "records", title: "Medical forms, printing, and notifications",
      body: "Submitted SMAPE and MAPE forms are stored for clinic review. Pending, approved, or other review labels describe the form's status; they are not a diagnosis or a promise of clinical clearance. If you print or save a record using your phone's print tools, the resulting copy is outside the app's access controls. Keep it private. With your device notification permission, home-service reminders and staff updates can be sent through Expo and Google FCM or Apple APNs, using a device push token, account identifier and notification content. Delivery depends on connectivity and provider configuration. Notifications remain available in the app; removing one does not remove the underlying appointment or medical record. Device registrations are updated on sign-in and session cleanup; offline sign-out cannot immediately revoke a registration already saved remotely.",
    },
    {
      id: "retention", title: "Retention, logout, and deletion requests",
      body: "Logging out attempts to clear the current account's local drafts, cached patient data, and saved session. It does not delete your clinic account, submitted SMAPE and MAPE forms, or appointment history from the clinic's systems. Clinic records, provider logs, and backups can have different retention requirements. This app does not specify a fixed retention period for every server record. Ask the clinic for its record-specific schedule and how a deletion or account-closure request will be handled, including any information it must retain.",
    },
    {
      id: "choices", title: "Your choices and privacy rights",
      body: "You can review your profile and update editable details in the app. Under the Philippine Data Privacy Act of 2012, rights can include being informed, access, correction, objection or withdrawal of consent, and blocking or deletion where the legal conditions apply. You may also raise a complaint with the National Privacy Commission. Some requests are subject to applicable legal duties and exceptions. Ask the clinic to explain any limitation; there is no instant account-deletion button in this version.",
      links: [{ label: "Read the Data Privacy Act of 2012", url: "https://privacy.gov.ph/data-privacy-act/" }],
    },
    {
      id: "minors", title: "Patients who need a guardian",
      body: "If a patient is a minor or needs an authorized representative, ask clinic staff how the account and any required consent should be handled. Use only information you are authorized to provide. Do not assume that entering a guardian's details in an SMAPE form replaces the clinic's consent process.",
    },
    {
      id: "contact", title: "Privacy questions or concerns",
      body: "Use Profile > Staff Support or email info@alphastarlabclinic.com and ask to speak with the person responsible for patient privacy. Say what you need, such as access, correction, account closure, or a privacy concern. The clinic may need to verify your identity. Do not include a password, PIN, verification code, or full medical record in an initial message.",
      links: [clinicEmail],
    },
    {
      id: "updates", title: "Updates to this notice",
      body: "Check the Last updated date when reviewing this notice. It should be revised when app features or clinic data practices change. A changed privacy notice does not remove your rights or replace any consent that is legally required for a new purpose. Ask the clinic if you need an explanation of a change.",
    },
  ],
};

export const termsAndConditionsNotice: PatientLegalNotice = {
  title: "Terms and Conditions",
  brandTitle: "Alphastar\u00a0Terms\n& Conditions",
  introduction: "These terms explain how to use Alphastar Mobile responsibly and what to expect from its patient features. Please read them together with the Privacy Policy. Ask clinic staff if anything is unclear before submitting information or requesting a service.",
  updatedAt: LEGAL_NOTICES_UPDATED,
  sections: [
    {
      id: "purpose", title: "What Alphastar Mobile is for",
      body: "Alphastar Mobile helps patients manage their profile, request available home services, check appointment updates, submit and view SMAPE and MAPE forms, manage account security, and get clinic or app guidance. The app does not book in-person clinic consultations or walk-in visits. Available services and app features may change; confirm a service with clinic staff when needed.",
    },
    {
      id: "account", title: "Your account and accurate information",
      body: "Use your own patient account, or act only with valid authority for the patient. Give accurate contact details and a complete home-service address. Keep your details current so the clinic can contact you. If a guardian or representative is needed, follow the clinic's requirements. Do not impersonate another person or use someone else's account or medical information without permission.",
    },
    {
      id: "credentials", title: "Protect your login and PIN",
      body: "Keep your password, six-digit PIN, and email verification codes private. Use Security Settings for supported changes. Email/password accounts use the app's password-change verification flow; Google passwords are managed through Google. Sign out when using a shared phone and tell clinic staff if you suspect unauthorized access. Do not send credentials in Chat With Us or Staff Support.",
    },
    {
      id: "requests", title: "Home-service requests need confirmation",
      body: "A submitted request is not a confirmed appointment. Staff must confirm the service, location coverage, available schedule, and any fees. Not every clinic service is available at home. Complete any requirements shown in Book Appointment, check your address, and review the request before submitting. Do not rely on a loading screen, draft, or an old cached status as confirmation.",
    },
    {
      id: "changes", title: "Rescheduling, cancellation, and fees",
      body: "Use Appointment Schedule for available reschedule or cancellation options. Read the form and confirm the action before submitting, then check the resulting status. A reschedule request may need clinic confirmation. Ask staff when an option is unavailable. Confirm prices, home-service charges, payment arrangements, and any refund or cancellation conditions directly with the clinic. These terms do not introduce an automatic charge, penalty, or refund promise.",
    },
    {
      id: "smpe", title: "SMAPE and MAPE forms and medical information",
      body: "Answer the appropriate Student Medical & Physical Examination (SMAPE) or Medical & Physical Examination (MAPE) form truthfully and review it before submitting. SMAPE includes school and guardian details; MAPE includes company/occupation and emergency-contact details. Use Medical History to view submissions and their review status. Edit only where the app permits it, or ask clinic staff to correct a record. A submitted form or an approved review label does not replace a clinician's examination, diagnosis, medical certificate, or treatment advice. Keep any printed or saved copy private.",
    },
    {
      id: "drafts", title: "Drafts, mobile data, and app availability",
      body: "A saved draft only keeps unfinished work on your device; it does not send a clinic request. Draft recovery can fail after the recovery window, storage problems, clearing app data, or reinstalling. Review your answers when reopening a form. Internet access through working mobile data or Wi-Fi is needed for sign-in, live status, submissions, account-security changes, and Staff Support. Cached pages may not show the latest information. Check the confirmation or status before repeating a submission.",
    },
    {
      id: "support", title: "Help Bot and clinic support",
      body: "The Help Bot is an automated guide, not a clinician or a live staff member. Topic replies, English/Tagalog translations, timestamps, and like/dislike feedback help you use the app; they do not confirm a booking, diagnose a condition, or guarantee a staff response. Opening Staff Support is a separate step, and staff availability can vary. For urgent medical concerns, contact emergency services or go to an appropriate medical facility; do not wait for this chat.",
    },
    {
      id: "conduct", title: "Use the app respectfully",
      body: "Use the app only for lawful, authorized patient and clinic purposes. Do not:",
      bullets: [
        "Harass, threaten, abuse, or impersonate patients or staff.",
        "Submit false forms, knowingly misleading requests, spam, or repeated requests intended to disrupt the clinic.",
        "Try to access another account, collect other patients' information, bypass access controls, or share confidential records without authority.",
        "Upload harmful files, exploit the app, or interfere with its services or networks.",
      ],
    },
    {
      id: "privacy", title: "Privacy and external services",
      body: "Read the Privacy Policy to understand account information, health forms, drafts, service providers, and support handoffs. Only provide information you are authorized to share. Links and third-party support tools have their own terms and privacy practices. Do not submit unnecessary sensitive information through those channels. Reading these terms does not give blanket permission to use health information for unrelated purposes.",
    },
    {
      id: "content", title: "App content and reasonable limitations",
      body: "Respect the rights in Alphastar's name, logo, software, and clinic materials. These terms do not prevent you from requesting or keeping an authorized copy of your own information. The app can experience outages, delays, or errors; contact staff if a request or record looks incorrect. Nothing here waives rights or responsibilities that cannot lawfully be excluded. These app terms are not a waiver of clinical responsibilities or patient privacy rights.",
    },
    {
      id: "contact", title: "Questions, concerns, and updates",
      body: "Contact clinic staff through Profile > Staff Support or info@alphastarlabclinic.com if you need an explanation, help with a request, or a correction. Check the Last updated date for changes. A revised notice does not silently create new charges or replace any consent that is legally required. Keep using current app versions and review the notices when features change.",
      links: [clinicEmail],
    },
  ],
};
