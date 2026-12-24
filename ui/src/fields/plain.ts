/** A text without its accents and capitals, to look for a few letters in a short list. */
export const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
