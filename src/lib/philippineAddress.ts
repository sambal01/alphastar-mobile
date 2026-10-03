import { PHLPOST_POSTAL_CODES } from "./phlpostPostalCodes";

const PSGC_API = "https://psgc.cloud/api";
const NCR_CODE = "1300000000";
const MANILA_CODE = "1380600000";

export type PhilippineLocation = {
  code: string;
  name: string;
  zipCode?: string;
  provinceCode?: string;
  cityCode?: string;
  type?: string;
};

type ApiLocation = {
  code?: string | number;
  name?: string;
  zip_code?: string | number | null;
  zipCode?: string | number | null;
  province_code?: string | number;
  provinceCode?: string | number;
  city_code?: string | number;
  municipality_code?: string | number;
  city_municipality_code?: string | number;
  cityCode?: string | number;
  type?: string;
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
    .filter((row) => row && /^\d{10}$/.test(String(row.code ?? "")) && typeof row.name === "string" && row.name.trim())
    .map((row) => ({
      code: String(row.code),
      name: row.name!.trim(),
      type: row.type,
      // PSGC codes identify administrative locations, not postal delivery areas.
      // Provider ZIP values have known errors (e.g. Baras and Cardona, Rizal).
      zipCode: "",
      provinceCode: String(row.province_code ?? row.provinceCode ?? "").trim(),
      cityCode: String(row.city_municipality_code ?? row.city_code ?? row.municipality_code ?? row.cityCode ?? "").trim(),
    }))
    .sort((first, second) => first.name.localeCompare(second.name));
}

function getCachedCollection(cacheKey: string, path: string, scope?: { provinceCode?: string; cityCode?: string; regionCode?: string }) {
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
      const rows = normalizeRows(parseRows(await response.json()))
        .filter((row) => {
          if (scope?.regionCode && !row.code.startsWith(scope.regionCode.slice(0, 2))) return false;
          // Scoped endpoints are the source of the hierarchy. Do not fall back
          // to the nationwide collection when an endpoint fails. HUC city codes
          // can have a different prefix from their geographical province.
          if (scope?.provinceCode && row.provinceCode && row.provinceCode !== scope.provinceCode) return false;
          if (scope?.provinceCode && !row.provinceCode) {
            const provincialCity = row.code.startsWith(scope.provinceCode.slice(0, 5));
            const regionalHuc = row.code.slice(0, 2) === scope.provinceCode.slice(0, 2) && row.code[2] === "3";
            if (!provincialCity && !regionalHuc) return false;
          }
          if (scope?.cityCode && row.cityCode && row.cityCode !== scope.cityCode) return false;
          if (scope?.cityCode && !row.code.startsWith(scope.cityCode.slice(0, -3))) return false;
          return true;
        })
        .map((row) => ({ ...row, ...scope }));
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

export async function getPhilippineProvinces() {
  const provinces = await getCachedCollection("provinces", "provinces");
  // NCR has no provinces, but patients still need it in this address selector.
  return [...provinces, { code: NCR_CODE, name: "Metro Manila" }]
    .sort((first, second) => first.name.localeCompare(second.name));
}

function getNcrLocations() {
  return getCachedCollection("ncr-locations", `regions/${NCR_CODE}/cities-municipalities`, { regionCode: NCR_CODE });
}

export function getCitiesAndMunicipalities(provinceCode: string) {
  const parentCode = provinceCode.trim();
  if (!/^\d{10}$/.test(parentCode)) return Promise.reject(new Error("Choose a province before choosing a city or municipality."));
  const code = encodeURIComponent(parentCode);
  if (parentCode === NCR_CODE) {
    return getNcrLocations().then(rows => rows
      .filter(row => row.type === "City" || row.type === "Mun")
      .map(row => ({ ...row, provinceCode: NCR_CODE })));
  }
  return getCachedCollection(
    `cities:${parentCode}`,
    `provinces/${code}/cities-municipalities`,
    { provinceCode: parentCode },
  );
}

export function getBarangays(cityCode: string): Promise<PhilippineLocation[]> {
  const parentCode = cityCode.trim();
  if (!/^\d{10}$/.test(parentCode)) return Promise.reject(new Error("Choose a city or municipality before choosing a barangay."));
  if (parentCode === MANILA_CODE) {
    // The provider exposes Manila's barangays through its submunicipalities,
    // not the otherwise empty City of Manila barangay endpoint.
    return getNcrLocations().then(async rows => {
      const districts = rows.filter(row => row.type === "SubMun" && row.code.startsWith("13806"));
      if (!districts.length) throw new Error("Manila barangays could not be loaded. Please try again.");
      const groups = await Promise.all(districts.map(district => getBarangays(district.code)));
      return groups.flat().map(row => ({ ...row, cityCode: MANILA_CODE }))
        .sort((first, second) => first.name.localeCompare(second.name, "en", { numeric: true }));
    });
  }
  const code = encodeURIComponent(parentCode);
  return getCachedCollection(`barangays:${parentCode}`, `cities-municipalities/${code}/barangays`, { cityCode: parentCode });
}

/** Conservative matching for saved names and official city-name variants. */
export function normalizeLocationName(value: string | undefined) {
  const normalized = String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\([^)]*\)/g, " ").trim()
    .replace(/^(?:city|municipality|province)\s+of\s+/, "")
    .replace(/\s+city$/, "")
    .replace(/\bsta\.?\b/g, "santa").replace(/\bsto\.?\b/g, "santo")
    .replace(/[^a-z0-9]/g, "");
  return normalized === "ncr" || normalized === "nationalcapitalregion" ? "metromanila" : normalized;
}

type PostalAddress = {
  province?: string;
  city?: string;
  provinceCode?: string;
  cityCode?: string;
  barangay?: string;
  village?: string;
  street?: string;
  houseNumber?: string;
};

export type PhilippinePostalCode = {
  zipCode: string;
  source: "phlpost" | null;
  scope: "municipality" | "locality" | "unknown" | "ambiguous";
};

const postalIndex = new Map<string, Set<string>>();
for (const [province, locality, zipCode] of PHLPOST_POSTAL_CODES) {
  const key = `${normalizeLocationName(province)}:${normalizeLocationName(locality)}`;
  const codes = postalIndex.get(key) || new Set<string>();
  codes.add(zipCode);
  postalIndex.set(key, codes);
}

const ANTIPOLO_POSTAL_LOCALITIES: Record<string, string> = {
  mayamot: "1871",
  bagongnayon: "1872",
  cogeo: "1872",
  langhaya: "1874",
  mambagat: "1875",
};

/**
 * PHLPost publishes postal delivery areas, not house/street geocoding.
 * Municipal results are general suggestions; a patient can enter a known
 * subarea ZIP. Only verified Antipolo localities have finer matching here.
 * Unlisted/ambiguous areas deliberately have no automatic ZIP.
 */
export function resolvePhilippinePostalCode(address: PostalAddress): PhilippinePostalCode {
  const province = normalizeLocationName(address.province);
  let city = normalizeLocationName(address.city);
  if (!province || !city) return { zipCode: "", source: null, scope: "unknown" };
  if (province === "rizal" && city === "montalban") city = "rodriguez";

  if (province === "rizal" && city === "antipolo") {
    const areaNames = [address.barangay, address.village]
      .filter((value): value is string => Boolean(value?.trim()))
      .map((value) => normalizeLocationName(value.replace(/^(?:barangay|brgy\.?)\s+/i, "")));
    const areaCodes = new Set(areaNames.map((name) => ANTIPOLO_POSTAL_LOCALITIES[name]).filter(Boolean));
    if (areaCodes.size === 1) return { zipCode: [...areaCodes][0], source: "phlpost", scope: "locality" };
    return { zipCode: "", source: "phlpost", scope: "ambiguous" };
  }

  const codes = postalIndex.get(`${province}:${city}`);
  if (!codes?.size) return { zipCode: "", source: null, scope: "unknown" };
  if (codes.size !== 1) return { zipCode: "", source: "phlpost", scope: "ambiguous" };
  return { zipCode: [...codes][0], source: "phlpost", scope: "municipality" };
}
