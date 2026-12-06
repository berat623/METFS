#!/usr/bin/env python3
"""
METFS NOW — Türkiye geneli canlı gözlem + Bölgesel MAX Radar toplayıcı.
Kaynaklar: MGM 81 il tüm otomatik istasyonlar, METAR, ve bölgesel MAX radarlar
(ist, brs, blk, izm, mgl, ant, zng, smn, trb, erz, krm, svs — Türkiye kompozit KULLANILMAZ).
"""
import concurrent.futures
import gzip
import json
import math
import os
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
RADAR_DIR = os.path.join(DATA_DIR, "radar")
MGM_META_GZ = os.path.join(DATA_DIR, "mgm_istasyonlar.json.gz")
OUT_JSON = os.path.join(DATA_DIR, "now.json")

# Bölgesel MGM MAX radarları (250 km menzil, 880x720) — kompozit kullanılmaz
RADAR_SITES = ["ist", "brs", "blk", "izm", "mgl", "ant", "zng", "smn", "trb", "erz", "krm", "svs"]

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
MGM_HEADERS = {
    "User-Agent": UA,
    "Origin": "https://www.mgm.gov.tr",
    "Referer": "https://www.mgm.gov.tr/",
    "Accept": "application/json, text/plain, */*",
}


def http_get(url, headers=None, timeout=20):
    req = urllib.request.Request(url, headers=headers or {"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except Exception:
            if attempt == 2:
                return None
            time.sleep(0.7 * (attempt + 1))
    return None


def valid_num(v, lo=-999.0, hi=99999.0, decimals=2):
    if v is None:
        return None
    try:
        f = float(v)
        if not math.isfinite(f) or f <= -999.0 or f == -9999.0:
            return None
        if f < lo or f > hi:
            return None
        return round(f, decimals)
    except Exception:
        return None


def load_mgm_meta():
    meta = {}
    if not os.path.exists(MGM_META_GZ):
        return meta
    try:
        with gzip.open(MGM_META_GZ, "rt", encoding="utf-8") as f:
            arr = json.load(f)
        for item in arr:
            sid = item.get("istNo") or item.get("merkezId") or item.get("id")
            # Preserve full 5-decimal GPS precision (~1 m accuracy instead of 0.01 deg = 1.1 km truncation!)
            lat = valid_num(item.get("enlem") or item.get("lat"), 34.0, 44.0, decimals=5)
            lon = valid_num(item.get("boylam") or item.get("lon"), 24.0, 46.0, decimals=5)
            if sid is not None and lat is not None and lon is not None:
                meta[int(sid)] = {
                    "name": (item.get("istAd") or item.get("ilce") or item.get("ad") or str(sid)).strip(),
                    "il": (item.get("il") or "").strip(),
                    "lat": lat,
                    "lon": lon,
                    "elev": int(round(valid_num(item.get("yukseklik") or item.get("rakim"), -50, 4500) or 0)),
                }
    except Exception as e:
        print(f"MGM meta okuma uyarisi: {e}")
    return meta


def fetch_mgm_plate(plate):
    url = f"https://servis.mgm.gov.tr/web/sondurumlar/ilTumSondurum?ilPlaka={plate}"
    raw = http_get(url, headers=MGM_HEADERS, timeout=20)
    if not raw:
        return []
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return []


def collect_mgm(meta):
    obs = []
    seen = set()
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
        futs = [ex.submit(fetch_mgm_plate, p) for p in range(1, 82)]
        for fut in concurrent.futures.as_completed(futs):
            rows = fut.result() or []
            for r in rows:
                sid = r.get("istNo")
                if sid is None or sid in seen:
                    continue
                m = meta.get(int(sid))
                if not m:
                    continue
                t = valid_num(r.get("sicaklik"), -50, 60)
                if t is None:
                    continue
                seen.add(sid)
                rh = valid_num(r.get("nem"), 1, 100)
                # Arızalı düşük nem sensörü elemesi (ör. deniz kenarında %2 nem)
                if rh is not None and rh <= 4 and m["elev"] < 1400 and t < 22:
                    rh = None
                w_kmh = valid_num(r.get("ruzgarHiz"), 0, 250)
                w_dir = valid_num(r.get("ruzgarYon"), 0, 360)
                mslp = valid_num(r.get("denizeIndirgenmisBasinc"), 950, 1060)
                p_akt = valid_num(r.get("aktuelBasinc"), 550, 1065)
                kap = valid_num(r.get("kapalilik"), 0, 10)
                p1 = valid_num(r.get("yagis1Saat"), 0, 300)
                p10 = valid_num(r.get("yagis10Dk"), 0, 100)
                p0 = valid_num(r.get("yagis00Now"), 0, 100)
                if p10 is None and p0 is not None:
                    p10 = p0
                p24 = valid_num(r.get("yagis24Saat"), 0, 600)
                snow = valid_num(r.get("karYukseklik"), 0, 500)
                sst = valid_num(r.get("denizSicaklik"), 0, 40)
                vis = valid_num(r.get("gorus"), 0, 50000)
                hadise = r.get("hadiseKodu") or ""

                # Kar sensörü kalite kontrolü (sıcak/alçak istasyonlardaki arızalı kar okumalarını ele)
                if snow is not None and snow > 0:
                    if t > 4.0 and m["elev"] < 800:
                        snow = None
                    elif t > 5.5 and m["elev"] < 1400:
                        snow = None
                    elif snow > 25 and t > 3.5 and m["elev"] < 1200:
                        snow = None
                    elif t > 9.0:
                        snow = None

                rec = {
                    "s": "MGM",
                    "n": m["name"],
                    "la": m["lat"],
                    "lo": m["lon"],
                    "el": m["elev"],
                    "t": t,
                }
                if rh is not None:
                    rec["rh"] = round(rh)
                if w_kmh is not None:
                    rec["w"] = round(w_kmh, 1)
                if w_dir is not None:
                    rec["wd"] = round(w_dir)
                if mslp is not None:
                    rec["p"] = round(mslp, 1)
                if p_akt is not None:
                    rec["pa"] = round(p_akt, 1)
                if kap is not None:
                    # MGM kapalilik 0..8 okta (veya 0..10) -> 0..100%
                    rec["cld"] = min(100, round(kap * 12.5)) if kap <= 8 else min(100, round(kap * 10))
                if p1 is not None and p1 > 0:
                    rec["p1"] = p1
                if p10 is not None and p10 > 0:
                    rec["p10"] = p10
                if p24 is not None and p24 > 0:
                    rec["p24"] = p24
                if snow is not None and snow > 0:
                    rec["sn"] = round(snow)
                if sst is not None:
                    rec["sst"] = sst
                if vis is not None:
                    rec["vis"] = round(vis)
                if hadise and hadise != "-9999":
                    rec["wx"] = str(hadise)
                obs.append(rec)
    return obs


def collect_metar():
    url = "https://aviationweather.gov/api/data/metar?bbox=35.5,25.5,42.5,45.0&format=json&hours=3"
    raw = http_get(url, timeout=15)
    if not raw:
        return []
    try:
        arr = json.loads(raw.decode("utf-8"))
    except Exception:
        return []
    latest = {}
    for m in arr:
        icao = m.get("icaoId")
        if not icao:
            continue
        ts = m.get("obsTime") or 0
        if icao in latest and (latest[icao].get("obsTime") or 0) >= ts:
            continue
        latest[icao] = m
    obs = []
    for icao, m in latest.items():
        lat = valid_num(m.get("lat"), 34, 44, decimals=5)
        lon = valid_num(m.get("lon"), 24, 46, decimals=5)
        t = valid_num(m.get("temp"), -50, 60)
        if lat is None or lon is None or t is None:
            continue
        td = valid_num(m.get("dewp"), -60, 45)
        wspd_kt = valid_num(m.get("wspd"), 0, 150)
        wgst_kt = valid_num(m.get("wgst"), 0, 180)
        wdir = valid_num(m.get("wdir"), 0, 360)
        altim = valid_num(m.get("altim"), 920, 1070)
        elev = int(round(valid_num(m.get("elev"), -50, 4500) or 0))
        vis_raw = m.get("visib")
        vis_m = None
        if isinstance(vis_raw, (int, float)):
            vis_m = round(float(vis_raw) * 1609.34)
        elif isinstance(vis_raw, str):
            s = vis_raw.replace("+", "").strip()
            try:
                vis_m = round(float(s) * 1609.34)
            except Exception:
                pass
        rec = {
            "s": "METAR",
            "n": f"{icao} ({m.get('name', '').split(',')[0].strip()})" if m.get("name") else icao,
            "la": round(lat, 4),
            "lo": round(lon, 4),
            "el": elev,
            "t": t,
        }
        if td is not None:
            rec["td"] = td
        if wspd_kt is not None:
            rec["w"] = round(wspd_kt * 1.852, 1)
        if wgst_kt is not None:
            rec["wg"] = round(wgst_kt * 1.852, 1)
        if wdir is not None:
            rec["wd"] = round(wdir)
        if altim is not None:
            rec["p"] = round(altim, 1)
        if vis_m is not None:
            rec["vis"] = vis_m
        if m.get("wxString"):
            rec["wx"] = str(m["wxString"])
        obs.append(rec)
    return obs


def fetch_regional_radar(site):
    url = f"https://www.mgm.gov.tr/FTPDATA/uzal/radar/{site}/{site}max15.jpg"
    out_path = os.path.join(RADAR_DIR, f"{site}max15.jpg")
    raw = http_get(url, headers=MGM_HEADERS, timeout=20)
    # 2876 byte placeholder resimlerini ele; gerçek 880x720 MAX radar > 25 KB olur
    if raw and len(raw) > 25000 and raw[:2] == b"\xff\xd8":
        with open(out_path, "wb") as f:
            f.write(raw)
        return site
    # Geçici zaman aşımında mevcut güncel disk radarını koru (radar kaybını önler)
    if os.path.exists(out_path) and os.path.getsize(out_path) > 25000:
        return site
    return None


def collect_regional_radars():
    os.makedirs(RADAR_DIR, exist_ok=True)
    # Eski kompozit radar varsa kaldır
    old_comp = os.path.join(DATA_DIR, "radar_comp.jpg")
    if os.path.exists(old_comp):
        try:
            os.remove(old_comp)
        except Exception:
            pass
    active = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        futs = [ex.submit(fetch_regional_radar, s) for s in RADAR_SITES]
        for fut in concurrent.futures.as_completed(futs):
            res = fut.result()
            if res:
                active.append(res)
    # Sırayı koru (ist, brs, blk önce)
    return [s for s in RADAR_SITES if s in active]


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    meta = load_mgm_meta()
    mgm_obs = collect_mgm(meta)
    metar_obs = collect_metar()
    radars = collect_regional_radars()

    all_obs = mgm_obs + metar_obs
    now_sec = int(time.time())
    payload = {
        "updatedEpochSec": now_sec,
        "counts": {"mgm": len(mgm_obs), "metar": len(metar_obs)},
        "radars": radars,
        "obs": all_obs,
    }
    if all_obs:
        with open(OUT_JSON, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        print(f"METFS NOW guncellendi: MGM={len(mgm_obs)}, METAR={len(metar_obs)}, MAX Radarlar={radars}")
    else:
        print("Uyari: Hic gozlem alinamadi, mevcut dosya korundu.")


if __name__ == "__main__":
    main()
