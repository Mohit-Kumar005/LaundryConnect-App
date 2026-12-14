import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Language = "en" | "hi";

const STORAGE_KEY = "lc-language";

const en = {
  "nav.home": "Home",
  "nav.vendors": "Browse vendors",
  "nav.services": "Services & pricing",
  "nav.howItWorks": "How it works",
  "nav.about": "About us",
  "nav.contact": "Contact",
  "nav.login": "Login",
  "nav.createAccount": "Create account",
  "nav.signOut": "Sign out",
  "nav.profile": "Your profile",
  "nav.publicSite": "Public site",

  "footer.platform": "Platform",
  "footer.company": "Company",
  "footer.account": "Account",
  "footer.tagline":
    "A multi-vendor laundry marketplace connecting customers, local vendors and delivery partners.",
  "footer.rights": "LaundryConnect. Academic project demonstration.",

  "role.customer": "Customer",
  "role.vendor": "Shop owner",
  "role.delivery": "Delivery partner",
  "role.admin": "Administrator",

  "nav.myOrders": "My Orders",
  "nav.trackOrder": "Track Order",
  "nav.notifications": "Notifications",
  "nav.overview": "Overview",
  "nav.myShop": "My Shop",
  "nav.pricing": "Pricing",
  "nav.reviews": "Reviews",
  "nav.availableJobs": "Available Jobs",
  "nav.myTasks": "My Tasks",
  "nav.earnings": "Earnings",
  "nav.vendorsAdmin": "Vendors",
  "nav.users": "Users",
  "nav.orders": "Orders",
  "nav.payouts": "Payouts",
  "nav.coupons": "Coupons",
  "nav.messages": "Messages",

  "status.PENDING": "Pending",
  "status.ACCEPTED": "Accepted",
  "status.REJECTED": "Rejected",
  "status.PICKED_UP": "Picked up",
  "status.IN_PROGRESS": "In progress",
  "status.READY": "Ready",
  "status.OUT_FOR_DELIVERY": "Out for delivery",
  "status.DELIVERED": "Delivered",
  "status.CANCELLED": "Cancelled",

  "common.loading": "Loading…",
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.submit": "Submit",
  "common.search": "Search",
  "common.apply": "Apply",
  "common.remove": "Remove",
  "common.close": "Close",
  "common.required": "This field is required",
  "common.invalidEmail": "Enter a valid email address",
  "common.error": "Something went wrong. Please try again.",

  "home.heroTitle": "Laundry day, without the laundry day",
  "home.heroSubtitle":
    "Compare verified local laundry vendors, see transparent per-garment pricing, and track doorstep pickup and delivery live.",
  "home.ctaBrowse": "Browse vendors",
  "home.ctaHow": "How it works",

  "checkout.title": "Checkout",
  "checkout.address": "Pickup address",
  "checkout.schedule": "Pickup schedule",
  "checkout.payment": "Payment",
  "checkout.coupon": "Coupon code",
  "checkout.items": "Items",
  "checkout.pickupFee": "Pickup fee",
  "checkout.deliveryFee": "Delivery fee",
  "checkout.expressFee": "Express fee",
  "checkout.discount": "Coupon discount",
  "checkout.total": "Total",
  "checkout.placeOrder": "Place order",
  "checkout.cod": "Cash on Delivery",
  "checkout.online": "Pay online",

  "order.allOrders": "All orders",
  "order.printInvoice": "Print invoice",
  "order.cancelOrder": "Cancel order",
  "order.reorder": "Order again",
  "order.items": "Items",
  "order.payment": "Payment",
  "order.pickupAddress": "Pickup address",
  "order.pickup": "Pickup",
  "order.deliveryBy": "Delivery by",
  "order.awaitingUpdate": "Awaiting next update",
  "order.cancellationReason": "Cancellation reason",
  "order.notFound": "This order could not be found.",
  "order.loadingOrder": "Loading order…",
  "order.total": "Total",
  "order.codLabel": "Cash on delivery",
  "order.onlineLabel": "Online payment",

  "chat.heading": "Messages",
  "chat.withShop": "Chat with the shop",
  "chat.withCustomer": "Chat with customer",
  "chat.empty": "No messages yet — ask the shop anything about this order.",
  "chat.placeholder": "Write a message…",
  "chat.send": "Send message",
  "chat.sendFailed": "Message could not be sent. Chat is available while the order is active.",

  "notif.title": "Notifications",
  "notif.empty": "No notifications yet",
  "notif.markAllRead": "Mark all read",

  "vendorOrders.title": "Shop orders",
  "vendorOrders.none": "No orders in this view.",
  "vendorOrders.accept": "Accept",
  "vendorOrders.reject": "Reject",
  "vendorOrders.markPaid": "Mark cash collected",
  "vendorOrders.saving": "Saving…",
  "vendorOrders.customer": "Customer",
  "vendorOrders.address": "Address",
  "vendorOrders.express": "Express",
  "vendorOrders.note": "Note",

  "auth.welcomeBack": "Welcome back",
  "auth.loginSubtitle": "Sign in to your LaundryConnect account",
  "auth.email": "Email",
  "auth.password": "Password",
  "auth.fullName": "Full name",
  "auth.phone": "Phone",
  "auth.signIn": "Sign in",
  "auth.signingIn": "Signing in…",
  "auth.createAccount": "Create account",
  "auth.creatingAccount": "Creating account…",
  "auth.noAccount": "Don't have an account?",
  "auth.haveAccount": "Already have an account?",
  "auth.chooseRole": "I am joining as a",

  "dashboard.welcome": "Welcome back",
  "dashboard.activeOrders": "Active orders",
  "dashboard.completedOrders": "Completed orders",
  "dashboard.totalSpent": "Total spent",
  "dashboard.recentOrders": "Recent orders",
  "dashboard.noOrders": "No orders yet — find a shop to get started.",

  "review.title": "Rate your experience",
  "review.submit": "Submit review",
  "review.thanks": "Thanks for your review!",

  "lang.english": "English",
  "lang.hindi": "हिन्दी",
} as const;

export type TranslationKey = keyof typeof en;

const hi: Record<TranslationKey, string> = {
  "nav.home": "होम",
  "nav.vendors": "धोबी घर देखें",
  "nav.services": "सेवाएँ और कीमतें",
  "nav.howItWorks": "यह कैसे काम करता है",
  "nav.about": "हमारे बारे में",
  "nav.contact": "संपर्क करें",
  "nav.login": "लॉग इन",
  "nav.createAccount": "खाता बनाएँ",
  "nav.signOut": "साइन आउट",
  "nav.profile": "आपकी प्रोफ़ाइल",
  "nav.publicSite": "सार्वजनिक साइट",

  "footer.platform": "प्लेटफ़ॉर्म",
  "footer.company": "कंपनी",
  "footer.account": "खाता",
  "footer.tagline":
    "ग्राहकों, स्थानीय धोबी घरों और डिलीवरी पार्टनरों को जोड़ने वाला मल्टी-वेंडर लॉन्ड्री मार्केटप्लेस।",
  "footer.rights": "LaundryConnect। शैक्षणिक परियोजना प्रदर्शन।",

  "role.customer": "ग्राहक",
  "role.vendor": "दुकान मालिक",
  "role.delivery": "डिलीवरी पार्टनर",
  "role.admin": "प्रशासक",

  "nav.myOrders": "मेरे ऑर्डर",
  "nav.trackOrder": "ऑर्डर ट्रैक करें",
  "nav.notifications": "सूचनाएँ",
  "nav.overview": "सारांश",
  "nav.myShop": "मेरी दुकान",
  "nav.pricing": "मूल्य निर्धारण",
  "nav.reviews": "समीक्षाएँ",
  "nav.availableJobs": "उपलब्ध काम",
  "nav.myTasks": "मेरे कार्य",
  "nav.earnings": "कमाई",
  "nav.vendorsAdmin": "दुकानें",
  "nav.users": "उपयोगकर्ता",
  "nav.orders": "ऑर्डर",
  "nav.payouts": "भुगतान",
  "nav.coupons": "कूपन",
  "nav.messages": "संदेश",

  "status.PENDING": "लंबित",
  "status.ACCEPTED": "स्वीकृत",
  "status.REJECTED": "अस्वीकृत",
  "status.PICKED_UP": "पिकअप हो गया",
  "status.IN_PROGRESS": "प्रक्रिया में",
  "status.READY": "तैयार",
  "status.OUT_FOR_DELIVERY": "डिलीवरी के लिए निकला",
  "status.DELIVERED": "डिलीवर हो गया",
  "status.CANCELLED": "रद्द",

  "common.loading": "लोड हो रहा है…",
  "common.save": "सहेजें",
  "common.cancel": "रद्द करें",
  "common.submit": "जमा करें",
  "common.search": "खोजें",
  "common.apply": "लागू करें",
  "common.remove": "हटाएँ",
  "common.close": "बंद करें",
  "common.required": "यह फ़ील्ड आवश्यक है",
  "common.invalidEmail": "मान्य ईमेल पता दर्ज करें",
  "common.error": "कुछ गलत हो गया। कृपया फिर प्रयास करें।",

  "home.heroTitle": "लॉन्ड्री का दिन, बिना लॉन्ड्री की परेशानी",
  "home.heroSubtitle":
    "सत्यापित स्थानीय लॉन्ड्री दुकानों की तुलना करें, प्रति-वस्त्र पारदर्शी कीमतें देखें और डोरस्टेप पिकअप व डिलीवरी को लाइव ट्रैक करें।",
  "home.ctaBrowse": "दुकानें देखें",
  "home.ctaHow": "यह कैसे काम करता है",

  "checkout.title": "चेकआउट",
  "checkout.address": "पिकअप पता",
  "checkout.schedule": "पिकअप समय",
  "checkout.payment": "भुगतान",
  "checkout.coupon": "कूपन कोड",
  "checkout.items": "वस्तुएँ",
  "checkout.pickupFee": "पिकअप शुल्क",
  "checkout.deliveryFee": "डिलीवरी शुल्क",
  "checkout.expressFee": "एक्सप्रेस शुल्क",
  "checkout.discount": "कूपन छूट",
  "checkout.total": "कुल",
  "checkout.placeOrder": "ऑर्डर करें",
  "checkout.cod": "कैश ऑन डिलीवरी",
  "checkout.online": "ऑनलाइन भुगतान",

  "order.allOrders": "सभी ऑर्डर",
  "order.printInvoice": "इनवॉइस प्रिंट करें",
  "order.cancelOrder": "ऑर्डर रद्द करें",
  "order.reorder": "फिर से ऑर्डर करें",
  "order.items": "वस्तुएँ",
  "order.payment": "भुगतान",
  "order.pickupAddress": "पिकअप पता",
  "order.pickup": "पिकअप",
  "order.deliveryBy": "डिलीवरी तक",
  "order.awaitingUpdate": "अगले अपडेट की प्रतीक्षा में",
  "order.cancellationReason": "रद्द करने का कारण",
  "order.notFound": "यह ऑर्डर नहीं मिला।",
  "order.loadingOrder": "ऑर्डर लोड हो रहा है…",
  "order.total": "कुल",
  "order.codLabel": "कैश ऑन डिलीवरी",
  "order.onlineLabel": "ऑनलाइन भुगतान",

  "chat.heading": "संदेश",
  "chat.withShop": "दुकान से चैट करें",
  "chat.withCustomer": "ग्राहक से चैट करें",
  "chat.empty": "अभी कोई संदेश नहीं — इस ऑर्डर के बारे में दुकान से कुछ भी पूछें।",
  "chat.placeholder": "संदेश लिखें…",
  "chat.send": "संदेश भेजें",
  "chat.sendFailed": "संदेश नहीं भेजा जा सका। ऑर्डर सक्रिय होने पर ही चैट उपलब्ध है।",

  "notif.title": "सूचनाएँ",
  "notif.empty": "अभी कोई सूचना नहीं",
  "notif.markAllRead": "सभी पढ़ी हुई करें",

  "vendorOrders.title": "दुकान के ऑर्डर",
  "vendorOrders.none": "इस सूची में कोई ऑर्डर नहीं।",
  "vendorOrders.accept": "स्वीकारें",
  "vendorOrders.reject": "अस्वीकारें",
  "vendorOrders.markPaid": "नकद प्राप्त हुआ",
  "vendorOrders.saving": "सहेजा जा रहा है…",
  "vendorOrders.customer": "ग्राहक",
  "vendorOrders.address": "पता",
  "vendorOrders.express": "एक्सप्रेस",
  "vendorOrders.note": "नोट",

  "auth.welcomeBack": "फिर से स्वागत है",
  "auth.loginSubtitle": "अपने LaundryConnect खाते में साइन इन करें",
  "auth.email": "ईमेल",
  "auth.password": "पासवर्ड",
  "auth.fullName": "पूरा नाम",
  "auth.phone": "फ़ोन",
  "auth.signIn": "साइन इन",
  "auth.signingIn": "साइन इन हो रहा है…",
  "auth.createAccount": "खाता बनाएँ",
  "auth.creatingAccount": "खाता बन रहा है…",
  "auth.noAccount": "खाता नहीं है?",
  "auth.haveAccount": "पहले से खाता है?",
  "auth.chooseRole": "मैं इस रूप में जुड़ रहा/रही हूँ",

  "dashboard.welcome": "फिर से स्वागत है",
  "dashboard.activeOrders": "सक्रिय ऑर्डर",
  "dashboard.completedOrders": "पूरे ऑर्डर",
  "dashboard.totalSpent": "कुल खर्च",
  "dashboard.recentOrders": "हाल के ऑर्डर",
  "dashboard.noOrders": "अभी कोई ऑर्डर नहीं — शुरू करने के लिए कोई दुकान चुनें।",

  "review.title": "अपना अनुभव रेट करें",
  "review.submit": "समीक्षा भेजें",
  "review.thanks": "आपकी समीक्षा के लिए धन्यवाद!",

  "lang.english": "English",
  "lang.hindi": "हिन्दी",
};

const dictionaries: Record<Language, Record<TranslationKey, string>> = { en, hi };

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");

  // Read the saved choice after hydration to avoid SSR mismatches.
  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "hi" || saved === "en") setLanguageState(saved);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    window.localStorage.setItem(STORAGE_KEY, lang);
  };

  const t = (key: TranslationKey) => dictionaries[language][key] ?? en[key];

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used inside LanguageProvider");
  return ctx;
}
