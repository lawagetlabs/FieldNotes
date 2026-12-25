import { sendSmtpSmokeEmail } from "../services/auth-email";

sendSmtpSmokeEmail()
  .then(() => console.log("SMTP delivery test accepted. Check the verified sender inbox."))
  .catch((error: unknown) => {
    const failure = typeof error === "object" && error !== null
      ? error as { code?: unknown; responseCode?: unknown }
      : {};
    const code = typeof failure.code === "string" ? failure.code : "SMTP_ERROR";
    const responseCode = typeof failure.responseCode === "number" ? `, response ${failure.responseCode}` : "";
    console.error(`SMTP delivery test failed (${code}${responseCode}). Check SMTP configuration and provider logs.`);
    process.exitCode = 1;
  });
