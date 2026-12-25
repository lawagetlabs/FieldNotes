type SignupSetting = "" | "true" | "false" | undefined;

export function isPublicSignupAllowed(nodeEnv: string, setting: SignupSetting): boolean {
  return setting === "true" || (setting !== "false" && nodeEnv !== "production");
}

export function isPasswordSignupAllowed(
  nodeEnv: string,
  publicSignup: SignupSetting,
  passwordSignup: SignupSetting
): boolean {
  return isPublicSignupAllowed(nodeEnv, publicSignup) &&
    (passwordSignup === "true" || (passwordSignup !== "false" && nodeEnv !== "production"));
}
