/**
 * Sample-account preview (mock data + role switcher). On in `vite dev`, or when a build is made with
 * VITE_ASCEL_PREVIEW=true on the command line. Vite inlines this at build time, so ordinary release
 * builds strip the preview code entirely. Never set VITE_ASCEL_PREVIEW in a .env file.
 */
export const previewEnabled = import.meta.env.DEV || import.meta.env.VITE_ASCEL_PREVIEW === 'true';
