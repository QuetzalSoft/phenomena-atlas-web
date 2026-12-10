import type messages from "@/i18n/messages/en.json";

/** What a gate protects, as the key of the message that says it in the reader's language. */
export type GateAction = keyof typeof messages.Gate.what;
