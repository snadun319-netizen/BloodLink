import { Router } from "express";
import {
  register,
  login,
  getMe,
  refresh,
  logout,
  sendOtp,
  verifyOtp,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  changePassword,
} from "../controllers/auth.controller";
import { authenticate, requireRole } from "../middleware/auth.middleware";
import {
  disableAdminMfa,
  getMfaStatus,
  regenerateRecoveryCodes,
  resetAdminMfa,
  verifyMfaEnrollment,
  verifyMfaLogin,
} from "../controllers/mfa.controller";
import {
  validateLoginInput,
  validateRegistrationInput,
  validateForgotPasswordInput,
  validateOtpInput,
  validateResetPasswordInput,
  validateSendOtpInput,
  validateTokenInput,
  validateChangePassword,
} from "../middleware/validation.middleware";
import {
  loginLimiter,
  registerLimiter,
  forgotPasswordLimiter,
  otpVerifyLimiter,
  otpSendLimiter,
} from "../middleware/rateLimiter.middleware";

const router = Router();

// ─── Registration ───────────────────────────────────────────────────────────
router.post("/register", registerLimiter, validateRegistrationInput, register);

// ─── Login ──────────────────────────────────────────────────────────────────
router.post("/login", loginLimiter, validateLoginInput, login);
router.post("/mfa/verify-login", loginLimiter, verifyMfaLogin);
router.post("/mfa/verify-enrollment", loginLimiter, verifyMfaEnrollment);
router.post("/mfa/reset", loginLimiter, resetAdminMfa);
router.get("/mfa/status", authenticate, requireRole("admin"), getMfaStatus);
router.post("/mfa/recovery-codes", loginLimiter, authenticate, requireRole("admin"), regenerateRecoveryCodes);
router.post("/mfa/disable", loginLimiter, authenticate, requireRole("admin"), disableAdminMfa);
router.post("/change-password", loginLimiter, authenticate, validateChangePassword, changePassword);

// ─── Token Management ───────────────────────────────────────────────────────
router.post("/refresh", validateTokenInput, refresh);
router.post("/logout", validateTokenInput, logout);

// ─── Authenticated Profile ──────────────────────────────────────────────────
router.get("/me", authenticate, getMe);

// ─── Registration OTP ───────────────────────────────────────────────────────
router.post("/send-otp", otpSendLimiter, validateSendOtpInput, sendOtp);
router.post("/verify-otp", otpVerifyLimiter, validateOtpInput, verifyOtp);

// ─── Forgot Password Flow ───────────────────────────────────────────────────
router.post("/forgot-password", forgotPasswordLimiter, validateForgotPasswordInput, forgotPassword);
router.post("/verify-reset-otp", otpVerifyLimiter, validateOtpInput, verifyResetOtp);
router.post("/reset-password", otpVerifyLimiter, validateResetPasswordInput, resetPassword);

export default router;
