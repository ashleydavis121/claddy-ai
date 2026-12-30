// Works out where the page is running and what that place allows.
/** True when Claddy AI is opened from its claude.ai link. That page blocks downloads from other sites. */
export const embedded = !!window.CLADDY_PREVIEW || typeof window.claude?.use === 'function';
const memo = {};
/** A claude.ai feature such as "downloads", or null when this visitor cannot use it. */
export const feature = (name) => (memo[name] ||= embedded && window.claude?.use ? Promise.resolve(window.claude.use(name)).catch(() => null) : Promise.resolve(null));
