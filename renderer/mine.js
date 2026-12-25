// A character of your own that stays private: assets/people/me.js and me.glb are in .gitignore. Without them this is null and nothing changes.
// me.js exports PRESET (as in presets.js), KIT (as in PEOPLE of people.js) and LABEL.
export const mine = await import('../assets/people/me.js').catch(() => null);
