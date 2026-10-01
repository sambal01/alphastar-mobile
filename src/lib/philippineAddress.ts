const PSGC_API = "https://psgc.cloud/api";

export type PhilippineLocation = {
  code: string;
  name: string;
  zipCode?: string;
  provinceCode?: string;
};

type ApiLocation = {
  code?: string | number;
  name?: string;
  zip_code?: string | number | null;
  zipCode?: string | number | null;
  province_code?: string | number;
  provinceCode?: string | number;
};

const locationCache = new Map<string, Promise<PhilippineLocation[]>>();

function parseRows(payload: unknown): ApiLocation[] {
  if (Array.isArray(payload)) return payload as ApiLocation[];
  if (!payload || typeof payload !== "object") return [];
  const result = payload as { data?: unknown; results?: unknown; items?: unknown };
  if (Array.isArray(result.data)) return result.data as ApiLocation[];
  if (Array.isArray(result.results)) return result.results as ApiLocation[];
  if (Array.isArray(result.items)) return result.items as ApiLocation[];
  return [];
}

function normalizeRows(rows: ApiLocation[]): PhilippineLocation[] {
  return rows
    .filter((row) => row && row.code != null && typeof row.name === "string" && row.name.trim())
    .map((row) => ({
      code: String(row.code),
      name: row.name!.trim(),
      zipCode: String(row.zip_code ?? row.zipCode ?? "").trim(),
      provinceCode: String(row.province_code ?? row.provinceCode ?? "").trim(),
    }))
    .sort((first, second) => first.name.localeCompare(second.name));
}

function getCachedCollection(cacheKey: string, path: string) {
  const cached = locationCache.get(cacheKey);
  if (cached) return cached;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const pending = fetch(`${PSGC_API}/${path}`, {
    headers: { Accept: "application/json" },
    signal: controller.signal,
  })
    .then(async (response) => {
      if (!response.ok) throw new Error("Location options could not be loaded. Check your connection and try again.");
      const rows = normalizeRows(parseRows(await response.json()));
      if (!rows.length) throw new Error("No location options were returned. Please try again.");
      return rows;
    })
    .finally(() => clearTimeout(timeout))
    .catch((error) => {
      locationCache.delete(cacheKey);
      throw error instanceof Error
        ? error
        : new Error("Location options could not be loaded. Check your connection and try again.");
    });

  locationCache.set(cacheKey, pending);
  return pending;
}

export function getPhilippineProvinces() {
  return getCachedCollection("provinces", "provinces");
}

export function getCitiesAndMunicipalities(provinceCode: string) {
  const code = encodeURIComponent(provinceCode);
  return getCachedCollection(
    `cities:${provinceCode}`,
    `cities-municipalities?province_code=${code}&per_page=2500&page=1`,
  );
}

export function getBarangays(cityCode: string) {
  const code = encodeURIComponent(cityCode);
  return getCachedCollection(`barangays:${cityCode}`, `cities-municipalities/${code}/barangays`);
}
