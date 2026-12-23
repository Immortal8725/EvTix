export type Mode = "dark" | "light";

export const modeStorageKey = "azantix-theme";

/** Plain module so the server layout receives a string, not a React client reference.
 *  Dark is the default; only a saved "light" choice switches the palette. */
export const modeBootScript = `try{if(localStorage.getItem('${modeStorageKey}')==='light')document.documentElement.setAttribute('data-theme','light')}catch(e){}`;
