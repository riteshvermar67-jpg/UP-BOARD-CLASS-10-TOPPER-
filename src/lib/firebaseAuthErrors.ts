import type { Language } from '../types.ts';
import { FIREBASE_PROJECT_ID } from '../firebase.ts';
import { t } from './api.ts';

interface MaybeFirebaseError {
  code?: unknown;
  message?: unknown;
}

/**
 * Maps genuine Firebase Auth error codes (err.code) into clear bilingual messages
 * while preserving the real Firebase error code and active project ID for diagnostics.
 */
export function formatFirebaseAuthError(err: unknown, lang: Language): string {
  const errObj = (err && typeof err === 'object' ? err : {}) as MaybeFirebaseError;
  const code = typeof errObj.code === 'string' ? errObj.code.trim() : '';
  const rawMessage = typeof errObj.message === 'string' ? errObj.message.trim() : '';
  const projectLabel = FIREBASE_PROJECT_ID || 'unknown-project';
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code) {
    console.error('[Firebase Auth Error]', {
      code,
      projectId: projectLabel,
      message: rawMessage,
    });
  }

  switch (code) {
    case 'auth/popup-closed-by-user':
      return t(
        lang,
        'Google लॉगिन पॉपअप बंद हो गया। कृपया पुनः प्रयास करें। (auth/popup-closed-by-user)',
        'Google sign-in popup was closed before completing sign-in. Please try again. (auth/popup-closed-by-user)'
      );
    case 'auth/cancelled-popup-request':
      return t(
        lang,
        'पिछला Google लॉगिन अनुरोध रद्द हो गया क्योंकि नया पॉपअप खुला। कृपया पुनः प्रयास करें। (auth/cancelled-popup-request)',
        'Previous Google sign-in popup request was cancelled. Please try again. (auth/cancelled-popup-request)'
      );
    case 'auth/popup-blocked':
      return t(
        lang,
        'ब्राउज़र ने Google साइन-इन पॉपअप को ब्लॉक कर दिया है। कृपया पॉपअप की अनुमति दें और पुनः प्रयास करें। (auth/popup-blocked)',
        'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again. (auth/popup-blocked)'
      );
    case 'auth/unauthorized-domain':
      return t(
        lang,
        `यह डोमेन (${currentHost || 'current domain'}) कनेक्टेड Firebase प्रोजेक्ट "${projectLabel}" के Authorized Domains में नहीं है। (auth/unauthorized-domain)`,
        `This domain (${currentHost || 'current domain'}) is not listed in Authorized Domains for connected Firebase project "${projectLabel}". (auth/unauthorized-domain)`
      );
    case 'auth/operation-not-allowed':
      return t(
        lang,
        `कनेक्टेड Firebase प्रोजेक्ट "${projectLabel}" में यह Sign-in Provider बंद है (Firebase error: auth/operation-not-allowed)। कृपया जाँचें कि आपने इसी प्रोजेक्ट "${projectLabel}" में यह Sign-in Method सक्षम किया है या सही Firebase प्रोजेक्ट कॉन्फ़िगर किया है।`,
        `Firebase returned auth/operation-not-allowed for connected project "${projectLabel}". Verify that this Sign-in provider is enabled inside project "${projectLabel}" or connect your intended Firebase project.`
      );
    case 'auth/configuration-not-found':
      return t(
        lang,
        `कनेक्टेड Firebase प्रोजेक्ट "${projectLabel}" में Authentication सेवा कॉन्फ़िगर नहीं मिली। (auth/configuration-not-found)`,
        `Firebase Authentication configuration was not found for project "${projectLabel}". (auth/configuration-not-found)`
      );
    case 'auth/email-already-in-use':
      return t(
        lang,
        'यह ईमेल पता पहले से पंजीकृत है। कृपया "ईमेल लॉगिन" टैब से साइन-इन करें। (auth/email-already-in-use)',
        'This email address is already registered. Please sign in using the Email Login tab. (auth/email-already-in-use)'
      );
    case 'auth/invalid-credential':
      return t(
        lang,
        'ईमेल पता या पासवर्ड गलत है, अथवा यह खाता Google से बना है। कृपया सही विवरण जाँचें। (auth/invalid-credential)',
        'Invalid email or password, or this account uses Google Sign-In. Please check your credentials. (auth/invalid-credential)'
      );
    case 'auth/wrong-password':
      return t(
        lang,
        'दर्ज किया गया पासवर्ड गलत है। कृपया सही पासवर्ड डालें या "पासवर्ड भूल गए?" का उपयोग करें। (auth/wrong-password)',
        'Incorrect password. Please try again or use "Forgot Password?". (auth/wrong-password)'
      );
    case 'auth/user-not-found':
      return t(
        lang,
        'इस ईमेल से कोई छात्र खाता नहीं मिला। कृपया पहले "नया पंजीकरण (Sign Up)" करें। (auth/user-not-found)',
        'No account found with this email address. Please register using "Sign Up" first. (auth/user-not-found)'
      );
    case 'auth/invalid-email':
      return t(
        lang,
        'कृपया मान्य ईमेल पता दर्ज करें। (auth/invalid-email)',
        'Please enter a valid email address. (auth/invalid-email)'
      );
    case 'auth/weak-password':
      return t(
        lang,
        'पासवर्ड कमजोर है। कृपया कम से कम 6 अक्षरों का मजबूत पासवर्ड चुनें। (auth/weak-password)',
        'Password is too weak. Please choose a password with at least 6 characters. (auth/weak-password)'
      );
    case 'auth/user-disabled':
      return t(
        lang,
        'यह खाता Firebase में अस्थायी रूप से निष्क्रिय (Disabled) है। कृपया सहायता से संपर्क करें। (auth/user-disabled)',
        'This account has been disabled in Firebase Authentication. Please contact support. (auth/user-disabled)'
      );
    case 'auth/account-exists-with-different-credential':
      return t(
        lang,
        'यह ईमेल किसी अन्य लॉगिन विधि से पहले से जुड़ा है। कृपया उसी विधि (Google या Email/Password) से लॉगिन करें। (auth/account-exists-with-different-credential)',
        'An account already exists with this email using a different sign-in method. Please sign in with that provider. (auth/account-exists-with-different-credential)'
      );
    case 'auth/too-many-requests':
      return t(
        lang,
        'बहुत अधिक प्रयास किए गए हैं। सुरक्षा कारणों से कृपया कुछ मिनट बाद पुनः प्रयास करें। (auth/too-many-requests)',
        'Too many attempts detected. Please wait a few minutes and try again. (auth/too-many-requests)'
      );
    case 'auth/network-request-failed':
      return t(
        lang,
        'इंटरनेट कनेक्शन या Firebase सर्वर से संपर्क नहीं हो सका। कृपया नेटवर्क जाँचकर पुनः प्रयास करें। (auth/network-request-failed)',
        'Network error connecting to Firebase Authentication. Please check your internet connection and retry. (auth/network-request-failed)'
      );
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
      return t(
        lang,
        `Firebase प्रोजेक्ट "${projectLabel}" की Web App API Key या कॉन्फ़िगरेशन अमान्य है। (${code})`,
        `Invalid Firebase Web App API key or app authorization for project "${projectLabel}". (${code})`
      );
    case 'auth/admin-restricted-operation':
      return t(
        lang,
        `कनेक्टेड Firebase प्रोजेक्ट "${projectLabel}" में नए पंजीकरण पर प्रतिबंध लगा है। (auth/admin-restricted-operation)`,
        `This authentication action is restricted by project settings on "${projectLabel}". (auth/admin-restricted-operation)`
      );
    case 'auth/missing-email':
      return t(
        lang,
        'कृपया अपना ईमेल पता दर्ज करें। (auth/missing-email)',
        'Please enter your email address. (auth/missing-email)'
      );
    case 'auth/missing-password':
      return t(
        lang,
        'कृपया अपना पासवर्ड दर्ज करें। (auth/missing-password)',
        'Please enter your password. (auth/missing-password)'
      );
    case 'auth/invalid-phone-number':
      return t(
        lang,
        'कृपया मान्य 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें (जैसे: 98XXXXXXXX)। (auth/invalid-phone-number)',
        'Please enter a valid 10-digit Indian mobile number (e.g. 98XXXXXXXX). (auth/invalid-phone-number)'
      );
    case 'auth/missing-phone-number':
      return t(
        lang,
        'कृपया अपना मोबाइल नंबर दर्ज करें। (auth/missing-phone-number)',
        'Please enter your mobile number. (auth/missing-phone-number)'
      );
    case 'auth/invalid-verification-code':
      return t(
        lang,
        'दर्ज किया गया 6 अंकों का OTP गलत है। कृपया SMS में प्राप्त सही कोड डालें। (auth/invalid-verification-code)',
        'The 6-digit OTP code entered is incorrect. Please check your SMS and try again. (auth/invalid-verification-code)'
      );
    case 'auth/code-expired':
      return t(
        lang,
        'यह OTP समय समाप्त (Expired) हो गया है। कृपया "नया OTP भेजें" पर क्लिक करें। (auth/code-expired)',
        'This OTP code has expired. Please tap "Resend OTP" to request a new code. (auth/code-expired)'
      );
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
      return t(
        lang,
        `reCAPTCHA सत्यापन पूरा नहीं हो सका या यह डोमेन (${currentHost || 'current domain'}) Firebase Authorized Domains में शामिल नहीं है। (${code})`,
        `reCAPTCHA verification failed or this domain (${currentHost || 'current domain'}) is not authorized for Phone Auth in Firebase project "${projectLabel}". (${code})`
      );
    case 'auth/billing-not-enabled':
      return t(
        lang,
        `Firebase प्रोजेक्ट "${projectLabel}" में लाइव SMS OTP के लिए Blaze प्लान या Firebase Phone Test Numbers सक्षम करना आवश्यक है। तब तक कृपया Google या Email से लॉगिन करें। (auth/billing-not-enabled)`,
        `Live SMS OTP requires Firebase Phone Auth billing (Blaze plan) or configured test phone numbers in project "${projectLabel}". Please use Google Sign-In or Email & Password meanwhile. (auth/billing-not-enabled)`
      );
    case 'auth/quota-exceeded':
      return t(
        lang,
        'दैनिक SMS OTP सीमा पूरी हो गई है। कृपया थोड़ी देर बाद प्रयास करें या Google/Email से लॉगिन करें। (auth/quota-exceeded)',
        'Daily SMS OTP quota exceeded for this Firebase project. Please try again later or sign in with Google/Email. (auth/quota-exceeded)'
      );
    case 'auth/internal-error':
      return t(
        lang,
        'Firebase प्रमाणीकरण सर्वर में अस्थायी त्रुटि हुई। कृपया कुछ क्षण बाद पुनः प्रयास करें। (auth/internal-error)',
        'Firebase Authentication encountered a temporary internal error. Please try again. (auth/internal-error)'
      );
    default:
      if (code && rawMessage) {
        return `${rawMessage} (${code})`;
      }
      if (rawMessage) {
        return rawMessage;
      }
      return t(
        lang,
        'प्रमाणीकरण विफल रहा। कृपया पुनः प्रयास करें।',
        'Authentication failed. Please try again.'
      );
  }
}
