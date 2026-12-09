import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatOnboardingPrototype } from "./chat-onboarding-prototype";

export const metadata: Metadata = {
  title: "Chat Onboarding Prototype",
  description: "Voice-first onboarding prototype with a live avatar surface, structured notes, and a generated learning-plan preview.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ChatOnboardingPrototypePage() {
  if (process.env.NODE_ENV === "production" || process.env.ENABLE_CHAT_ONBOARDING_PROTOTYPE !== "true") {
    notFound();
  }
  return <ChatOnboardingPrototype />;
}
