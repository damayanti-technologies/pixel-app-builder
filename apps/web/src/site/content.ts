import {
  Globe2,
  SlidersHorizontal,
  Package,
  Download,
  Image,
  Palette,
  MonitorSmartphone,
  FileBox,
  BookOpen,
  Layers3,
  Settings2,
  AppWindow,
  Smartphone,
} from "lucide-react";

export const sections = [
  ["home", "Home"],
  ["features", "Features"],
  ["how-it-works", "How It Works"],
  ["pricing", "Pricing"],
  ["faq", "FAQ"],
  ["about", "About"],
  ["contact", "Contact"],
] as const;
export const steps = [
  {
    icon: Globe2,
    title: "Enter your website",
    text: "Start with the URL of your existing mobile-friendly website.",
  },
  {
    icon: SlidersHorizontal,
    title: "Customize your app",
    text: "Choose a name, icon, splash screen, and colors that feel like your brand.",
  },
  {
    icon: Package,
    title: "Generate your app",
    text: "Request an Android build in APK or AAB format.",
  },
  {
    icon: Download,
    title: "Download and publish",
    text: "Download your build and follow our Google Play publishing guidance.",
  },
];
export const features = [
  {
    icon: Globe2,
    name: "Website to Android app",
    copy: "Bring your existing website into a dedicated Android WebView.",
  },
  {
    icon: AppWindow,
    name: "Custom app icon",
    copy: "Give your app a recognizable place on the home screen.",
  },
  {
    icon: Image,
    name: "Custom splash screen",
    copy: "Set the first visual your visitors see when the app opens.",
  },
  {
    icon: Palette,
    name: "Theme customization",
    copy: "Carry your brand colors through the app frame.",
  },
  {
    icon: Settings2,
    name: "WebView configuration",
    copy: "Choose navigation behavior and how external links open.",
  },
  {
    icon: MonitorSmartphone,
    name: "Application preview",
    copy: "Review the mobile presentation before requesting a build.",
  },
  {
    icon: Smartphone,
    name: "APK generation",
    copy: "Prepare an installable Android package for device testing.",
  },
  {
    icon: FileBox,
    name: "AAB generation",
    copy: "Prepare an Android App Bundle for a Google Play release.",
  },
  {
    icon: BookOpen,
    name: "Google Play publishing guidance",
    copy: "Work through store listings, disclosures, and submission steps.",
  },
  {
    icon: Layers3,
    name: "Project management",
    copy: "Organize application settings and track builds in one workspace.",
  },
];
export const plans = [
  {
    name: "Free",
    description: "Explore the platform and its workflow.",
    price: "To be announced",
  },
  {
    name: "Starter",
    description: "Basic generation for a first Android application.",
    price: "To be announced",
  },
  {
    name: "Pro",
    description: "Additional customization and build options.",
    price: "To be announced",
  },
  {
    name: "Business",
    description: "Higher usage and advanced support.",
    price: "To be announced",
  },
];
// Set only after the operating brand confirms a public enquiry address.
export const contactDetails: { email?: string } = {};
export const questions = [
  [
    "What is AppDock?",
    "AppDock is a platform in development for website owners who want to bring their sites to Android. The public product guide and builder concept are available to explore today.",
  ],
  [
    "How does website-to-app conversion work?",
    "Save your HTTPS website and app settings, then request an APK or AAB from My Applications. A separate worker builds and signs the Android WebView app.",
  ],
  [
    "Do I need programming knowledge?",
    "The workflow is designed for website owners without coding experience. You will need a website you own or have permission to use.",
  ],
  [
    "Can I customize my application?",
    "Signed-in customers can configure a name, icon, splash screen, theme, and navigation, then preview and save their settings.",
  ],
  [
    "Will I receive an APK?",
    "On a build-enabled deployment, you can download the signed APK for seven days after your build completes. An APK is the Android package you can install on a compatible device.",
  ],
  [
    "What is an AAB?",
    "An Android App Bundle is a publishing format. Google Play uses it to produce optimized packages for different devices.",
  ],
  [
    "Can I publish my application on Google Play?",
    "Publishing guidance is planned. You’ll need your own Play Console account and a compliant app. Google reviews submissions and decides approval.",
  ],
  [
    "Does my website need to be mobile-friendly?",
    "Yes. The WebView presents your website’s layout, so responsive pages, readable type, and touch-friendly controls matter.",
  ],
  [
    "Can I update my application later?",
    "Changes to your hosted site can appear when the WebView reloads it. Changes to native settings or packaged assets require a new build. Request a new build after saving your changes.",
  ],
  [
    "Is AppDock currently available?",
    "You can explore the public site and illustrative preview today. Customer accounts and the dashboard are available on Firebase-configured deployments. Customers can save and preview configurations. APK and AAB generation requires a configured Android worker.",
  ],
];
