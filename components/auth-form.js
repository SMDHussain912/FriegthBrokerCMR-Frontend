"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

// Until React can handle submission, keep credentials out of native navigation.
export function AuthForm({ children, className, ...props }) {
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  return (
    <form {...props} method="post">
      <fieldset disabled={!ready} className={className}>
        {children}
      </fieldset>
      <noscript>Enable JavaScript to use this form.</noscript>
    </form>
  );
}
