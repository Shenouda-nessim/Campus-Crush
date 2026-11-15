// The set phrases for an anonymous note. Set phrases only: no free text, nothing sexual, so a note can't be used to insult or pressure anyone.
export const PHRASES = ["interesting", "really funny", "so kind", "beautiful", "really smart", "really good-looking", "effortlessly cool", "easy to talk to"];
export const DEFAULT_PHRASE = "interesting";

// People can switch these off in settings. If they have, they receive the default phrase instead.
export const APPEARANCE = ["beautiful", "really good-looking"];

// A phrase from the list, or null.
export const cleanPhrase = (p) => (PHRASES.includes(p) ? p : null);

// What the person receives, after their own settings: appearance phrases become the default if they turned those off.
export const shownPhrase = (p, hideLooks) => (!cleanPhrase(p) ? DEFAULT_PHRASE : hideLooks && APPEARANCE.includes(p) ? DEFAULT_PHRASE : p);

export const phraseSentence = (p) => `Someone at your school thinks you’re ${p}.`;
