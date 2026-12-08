// GET /api/offices, GET /api/countries
import { db } from "../db.ts";
import { cache } from "../integration/cache.ts";
import { fetchWithTimeout, query } from "../integration/http.ts";
import { readShared } from "../paths.ts";

type Country = { code: string; name: string };
type RestCountry = { cca2: string; name: { common: string } };

const bundledCountries = readShared<Country[]>("seed/countries.json");
const DAY = 24 * 60 * 60 * 1000;

// #region sjs:choices-from-web.server
export function listOffices(req: Request) {
  // Accept one region: the first ?region= when the query repeats it
  const region = query(req, "region") ?? "";
  return Response.json(db(req).prepare("SELECT id, name FROM offices WHERE region = ? ORDER BY name").all(region));
}

// Fetch country choices through the backend to avoid cross-origin requests from the browser
export async function listCountries() {
  let countries = cache.get<Country[]>("countries");
  if (!countries) {
    try {
      const response = await fetchWithTimeout("https://restcountries.com/v3.1/all?fields=name,cca2", { timeout: 5000 });
      countries = ((await response.json()) as RestCountry[]).map((country) => ({ code: country.cca2, name: country.name.common }))
        .sort((a, b) => a.name.localeCompare(b.name));
      cache.set("countries", countries, DAY);
    } catch (error) {
      // Cache the bundled list to avoid retrying the provider on every request
      console.warn(`restcountries.com failed (${(error as Error).message}); serving shared/seed/countries.json`);
      countries = bundledCountries;
      cache.set("countries", countries, 10 * 60 * 1000);
    }
  }
  return Response.json(countries, { headers: { "Cache-Control": "public, max-age=86400" } });
}
// #endregion
