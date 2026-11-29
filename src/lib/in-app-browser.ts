"use client";

// Whether the page is open in another app's embedded browser (a link tapped in
// Instagram or Facebook, say). Google refuses OAuth from these with a
// `disallowed_useragent` error:
// https://developers.google.com/identity/protocols/oauth2/policies
//
// A hint for showing help text, never a reason to disable anything: user
// agents can be wrong. WhatsApp isn't listed because it normally opens links
// in the phone's own browser. A missing "Safari/" on iOS isn't used either:
// sites saved to the home screen lack it too.

import { useSyncExternalStore } from "react";

const IN_APP_BROWSER = new RegExp(
  [
    "\\bInstagram\\b",
    "\\bFBAN/|\\bFBAV/|\\bFB_IAB/", // Facebook and Messenger
    "; wv\\)", // any Android WebView; Chrome and Custom Tabs don't send it
  ].join("|"),
);

const noopSubscribe = () => () => {};

/** False on the server and during hydration, the real answer after. */
export function useInAppBrowser(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => IN_APP_BROWSER.test(navigator.userAgent),
    () => false,
  );
}
