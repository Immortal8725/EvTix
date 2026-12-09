export type Choice = "system" | "light" | "dark";

export const themeStorageKey = "azantix-theme";

/** Plain module so the server layout receives a string, not a React client reference. */
export const themeBootScript = `try{var t=localStorage.getItem('${themeStorageKey}');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}`;
