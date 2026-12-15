// Shared with the production build so the policy follows the exact URLs the tools request.
export const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
export const RAIL_FEEDS = [
  { line: "LRT-1", url: "https://lrmc.ph/wp-json/wp/v2/posts", query: "per_page=3&_fields=date,link,title" },
  { line: "LRT-2", url: "https://www.lrta.gov.ph/wp-json/wp/v2/posts", query: "per_page=3&search=advisory&_fields=date,link,title" },
] as const;
