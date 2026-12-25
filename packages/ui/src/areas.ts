"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ComboOption } from "./components/Combobox";

type Named = { name: string; name_en: string };
export type Province = Named & { code: number };
export type PostalCode = { code: string; where: string; where_en: string };
export type District = Named & { subdistricts: (Named & { postal_codes: PostalCode[] })[] };
export type Address = { subdistrict: string; district: string; province: string; postal_code: string };
export type AreaSource = { provinces: () => Promise<Province[]>; districts: (provinceCode: number) => Promise<District[]> };

const NOTHING = { subdistrict: "", district: "", province: "", postal_code: "" };

/** Choosing a Thai address: province, then district, then subdistrict, which brings the postal code.
 * Names are kept in Thai whatever the language of the page, because they go on the parcel. `source` must stay the same object.
 * active: off while there is no address to give, or while it is typed by hand because the list does not have the place. */
export function useAreas(value: Address, change: (part: Partial<Address>) => void, source: AreaSource, lang: "th" | "en", active = true) {
  const [provinces, setProvinces] = useState<Province[] | null>(null);
  const [inside, setInside] = useState<{ code: number; districts: District[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!active || provinces) return;
    let gone = false;
    source.provinces().then((p) => { if (!gone) { setProvinces(p); setFailed(false); } }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [active, provinces, source, round]);

  const province = provinces?.find((p) => p.name === value.province);
  const code = province?.code;
  useEffect(() => {
    if (!active || code === undefined || inside?.code === code) return;
    let gone = false;
    source.districts(code).then((districts) => { if (!gone) { setInside({ code, districts }); setFailed(false); } }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [active, code, inside, source, round]);

  const districts = inside && inside.code === code ? inside.districts : null;
  const district = districts?.find((d) => d.name === value.district);
  const subdistrict = district?.subdistricts.find((s) => s.name === value.subdistrict);

  // Typed freely before there was a list, or gone from it since: it cannot be sent, so it must not look chosen.
  useEffect(() => {
    if (!active) return;
    if (provinces && value.province && !province) change(NOTHING);
    else if (districts && value.district && !district) change({ ...NOTHING, province: value.province });
    else if (district && value.subdistrict && !subdistrict) change({ subdistrict: "", postal_code: "" });
  }, [active, provinces, districts, value.province, value.district, value.subdistrict]); // eslint-disable-line react-hooks/exhaustive-deps

  const options = useCallback((rows: Named[] | undefined | null): ComboOption[] => (rows ?? [])
    .map((r) => ({ value: r.name, label: lang === "en" ? r.name_en : r.name, also: lang === "en" ? r.name : r.name_en }))
    .sort((a, b) => a.label.localeCompare(b.label, lang)), [lang]);

  return {
    failed, retry: () => { setFailed(false); setRound((n) => n + 1); },
    provinces: useMemo(() => options(provinces), [options, provinces]),
    districts: useMemo(() => options(districts), [options, districts]),
    subdistricts: useMemo(() => options(district?.subdistricts), [options, district]),
    /** More than one: the customer has to say which part of the subdistrict. */
    postalCodes: (subdistrict?.postal_codes ?? []).map((c) => ({ code: c.code, where: lang === "en" ? c.where_en : c.where })),
    pickProvince: (name: string) => change({ ...NOTHING, province: name }),
    pickDistrict: (name: string) => change({ district: name, subdistrict: "", postal_code: "" }),
    pickSubdistrict: (name: string) => {
      const codes = district?.subdistricts.find((s) => s.name === name)?.postal_codes ?? [];
      change({ subdistrict: name, postal_code: codes.length === 1 ? codes[0]!.code : "" });
    },
  };
}
