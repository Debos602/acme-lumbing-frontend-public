import axios from "axios";

// Vite env vars must start with VITE_. The shortener base must be provided in env.
const SHORTENER_BASE = import.meta.env.VITE_LINK_SHORTENER_BASE;
const SHORTEN_ENDPOINT = import.meta.env.VITE_LINK_SHORTENER_ENDPOINT || "/api/url/shorten";

if (!SHORTENER_BASE) {
  console.warn("VITE_LINK_SHORTENER_BASE not set. Link shortening will be disabled.");
}

// Shorten a URL using the external shortener service.
// Returns the shortened URL string on success, otherwise returns null.
export const shortenUrl = async (longUrl, timeoutMs = 5000) => {
  if (!longUrl) return null;

  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);

    if (!SHORTENER_BASE) {
      // If no shortener configured, skip network call and return null so callers fall back to long URL
      clearTimeout(id);
      return null;
    }

    const response = await axios.post(
      `${SHORTENER_BASE}${SHORTEN_ENDPOINT}`,
      { longUrl },
      {
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
      }
    );

    clearTimeout(id);

    if (response && response.data && (response.data.shortUrl || response.data.data?.shortUrl)) {
      // Support both shortUrl at top-level or nested under data for different server implementations
      return response.data.shortUrl || response.data.data.shortUrl;
    }

    // If service returns a different shape, try best-effort
    return null;
  } catch (error) {
    // Don't throw — link shortener is optional, caller should fallback to original URL
    console.warn("Link shortener failed:", error?.message || error);
    return null;
  }
};

export default shortenUrl;
