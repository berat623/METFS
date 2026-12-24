#!/usr/bin/env python3
"""
METFS NOW — Türkiye geneli canlı gözlem + Bölgesel MAX Radar toplayıcı.
Kaynaklar: MGM 81 il tüm otomatik istasyonlar, METAR, ve bölgesel MAX radarlar
(ist, brs, blk, izm, mgl, ant, zng, smn, trb, erz, krm, svs — Türkiye kompozit KULLANILMAZ).
"""
import concurrent.futures
import datetime
import gzip
import json
import math
import os
import struct
import subprocess
import time
import urllib.parse
import urllib.request
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
RADAR_DIR = os.path.join(DATA_DIR, "radar")
MGM_META_GZ = os.path.join(DATA_DIR, "mgm_istasyonlar.json.gz")
OUT_JSON = os.path.join(DATA_DIR, "now.json")
BIAS_JSON = os.path.join(DATA_DIR, "station_bias.json")
NOW_BIN = os.path.join(DATA_DIR, "now.bin")
UKMO_BIN = os.path.join(DATA_DIR, "ukmo.bin")
UKMO_PARTIAL = os.path.join(DATA_DIR, "ukmo_partial.json")
PWS_ELEV_JSON = os.path.join(DATA_DIR, "pws_elev_cache.json")
PWS_WXM_CACHE_JSON = os.path.join(DATA_DIR, "pws_wxm_cache.json")
PACKER = os.path.join(ROOT, "scripts", "pack-data.js")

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
                m_rec = {
                    "name": (item.get("istAd") or item.get("ilce") or item.get("ad") or str(sid)).strip(),
                    "il": (item.get("il") or "").strip(),
                    "lat": lat,
                    "lon": lon,
                    "elev": int(round(valid_num(item.get("yukseklik") or item.get("rakim"), -50, 4500) or 0)),
                }
                if item.get("tpi") is not None:
                    m_rec["tpi"] = round(float(item["tpi"]), 1)
                if item.get("dsea") is not None:
                    m_rec["dsea"] = round(float(item["dsea"]), 2)
                if item.get("slp") is not None:
                    m_rec["slp"] = round(float(item["slp"]), 1)
                meta[int(sid)] = m_rec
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
                if "tpi" in m:
                    rec["tpi"] = m["tpi"]
                if "dsea" in m:
                    rec["dsea"] = m["dsea"]
                if "slp" in m:
                    rec["slp"] = m["slp"]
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


# =========================================================================
# AWS TERRARIUM DEM ELEVATION RESOLVER (Pure stdlib PNG decoder + cache)
# =========================================================================
_DEM_TILE_MEM = {}


def _decode_png_rgb(raw_bytes):
    if not raw_bytes or raw_bytes[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    pos = 8
    w = h = color_type = 0
    idat = bytearray()
    n = len(raw_bytes)
    while pos + 8 <= n:
        length = struct.unpack(">I", raw_bytes[pos:pos + 4])[0]
        ctype = raw_bytes[pos + 4:pos + 8]
        chunk = raw_bytes[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            w, h, bit_depth, color_type = struct.unpack(">IIBB", chunk[:10])
            if bit_depth != 8 or color_type not in (2, 6):
                return None
        elif ctype == b"IDAT":
            idat.extend(chunk)
        elif ctype == b"IEND":
            break
    if w != 256 or h != 256 or not idat:
        return None
    bpp = 3 if color_type == 2 else 4
    stride = w * bpp
    raw = zlib.decompress(bytes(idat))
    out = bytearray(h * stride)
    prev = bytes(stride)
    in_off = 0
    for y in range(h):
        ftype = raw[in_off]
        in_off += 1
        row = bytearray(raw[in_off:in_off + stride])
        in_off += stride
        if ftype == 1:
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 0xFF
        elif ftype == 2:
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 0xFF
        elif ftype == 3:
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                row[i] = (row[i] + pr) & 0xFF
        out[y * stride:(y + 1) * stride] = row
        prev = row
    return (bpp, out)


def load_pws_elev_cache():
    if os.path.exists(PWS_ELEV_JSON):
        try:
            with open(PWS_ELEV_JSON, "r", encoding="utf-8") as f:
                obj = json.load(f)
            if isinstance(obj, dict):
                return obj
        except Exception:
            pass
    return {}


def save_pws_elev_cache(cache):
    try:
        with open(PWS_ELEV_JSON, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False, separators=(",", ":"))
    except Exception:
        pass


def lookup_dem_elev(lat, lon, elev_cache):
    ck = f"{lat:.4f},{lon:.4f}"
    if ck in elev_cache:
        return int(elev_cache[ck])
    z = 10
    scale = 1 << z
    rad = math.radians(lat)
    merc_y = (1.0 - math.log(math.tan(rad) + 1.0 / math.cos(rad)) / math.pi) * 0.5
    gx = ((lon + 180.0) / 360.0) * scale * 256.0
    gy = merc_y * scale * 256.0
    tx, ty = int(gx) >> 8, int(gy) >> 8
    px, py = max(0, min(255, int(gx) & 255)), max(0, min(255, int(gy) & 255))
    tkey = f"{z}/{tx}/{ty}"
    tile = _DEM_TILE_MEM.get(tkey)
    if tile is None:
        raw = http_get(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png", timeout=12)
        tile = _decode_png_rgb(raw) if raw else False
        _DEM_TILE_MEM[tkey] = tile
    if tile and tile is not False:
        bpp, buf = tile
        off = (py * 256 + px) * bpp
        el = (buf[off] * 256 + buf[off + 1] + buf[off + 2] / 256.0) - 32768.0
        el_i = max(0, int(round(el)))
        elev_cache[ck] = el_i
        return el_i
    return 0


def _in_turkey_bbox(lat, lon):
    return lat is not None and lon is not None and 35.5 <= lat <= 42.5 and 25.5 <= lon <= 45.0


# =========================================================================
# MULTI-NETWORK PWS COLLECTORS (WeatherXM + Netatmo + Davis + Ecowitt + Ambient)
# =========================================================================
def collect_weatherxm(elev_cache):
    """WeatherXM public Explorer API (zero auth): rolling-cache polite collector for all active Turkish stations."""
    raw = http_get("https://api.weatherxm.com/api/v1/cells", timeout=20)
    tr_cells = []
    if raw:
        try:
            cells = json.loads(raw.decode("utf-8"))
            for c in cells:
                cnt = int(c.get("active_device_count") or 0)
                if cnt <= 0:
                    continue
                ctr = c.get("center")
                if not ctr:
                    continue
                la, lo = valid_num(ctr.get("lat"), 35.5, 42.5, 5), valid_num(ctr.get("lon"), 25.5, 45.0, 5)
                if la is not None and lo is not None:
                    tr_cells.append((c["index"], cnt))
        except Exception:
            pass

    cache = {}
    if os.path.exists(PWS_WXM_CACHE_JSON):
        try:
            with open(PWS_WXM_CACHE_JSON, "r", encoding="utf-8") as f:
                obj = json.load(f)
            if isinstance(obj, dict):
                cache = obj
        except Exception:
            cache = {}

    now_ts = time.time()
    # Sort active cells: oldest/uncached first, tie-break by highest station count
    tr_cells.sort(key=lambda item: (cache.get(item[0], {}).get("ts", 0), -item[1]))

    t_start = time.time()
    max_budget_s = 25.0
    fetched = 0
    for idx, _cnt in tr_cells:
        if time.time() - t_start >= max_budget_s:
            break
        # Skip cells already refreshed in the last 10 minutes
        if now_ts - cache.get(idx, {}).get("ts", 0) < 600:
            break
        url = f"https://api.weatherxm.com/api/v1/cells/{idx}/devices"
        devs = None
        rate_limited = False
        for attempt in range(2):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
                with urllib.request.urlopen(req, timeout=10) as resp:
                    devs = json.loads(resp.read().decode("utf-8"))
                break
            except Exception as exc:
                if getattr(exc, "code", None) == 429:
                    if attempt == 0:
                        time.sleep(2.5)
                        continue
                    rate_limited = True
                break
        if rate_limited:
            break
        if devs is None:
            continue

        cell_obs = []
        for d in devs or []:
            did = d.get("id")
            if not did or not d.get("isActive"):
                continue
            qod = (d.get("metrics") or {}).get("qod_score")
            if qod is not None and qod < 55:
                continue
            cw = d.get("current_weather") or {}
            ts_s = cw.get("timestamp")
            if not ts_s:
                continue
            try:
                dt = datetime.datetime.fromisoformat(ts_s.replace("Z", "+00:00"))
                obs_ts = dt.timestamp()
                if abs(now_ts - obs_ts) > 3600:
                    continue
            except Exception:
                continue
            ctr = d.get("location") or d.get("cellCenter") or {}
            lat = valid_num(ctr.get("lat"), 35.5, 42.5, 5)
            lon = valid_num(ctr.get("lon"), 25.5, 45.0, 5)
            if not _in_turkey_bbox(lat, lon):
                continue
            t = valid_num(cw.get("temperature"), -50, 60)
            rh = valid_num(cw.get("humidity"), 1, 100)
            td = valid_num(cw.get("dew_point"), -60, 45)
            # WeatherXM reports true station barometric pressure -> store as `pa`!
            pa = valid_num(cw.get("pressure"), 550, 1065)
            w_ms = valid_num(cw.get("wind_speed"), 0, 70)
            wg_ms = valid_num(cw.get("wind_gust"), 0, 90)
            wd = valid_num(cw.get("wind_direction"), 0, 360)
            p24 = valid_num(cw.get("precipitation_accumulated"), 0, 600)
            if t is None and rh is None and pa is None and w_ms is None:
                continue
            el = lookup_dem_elev(lat, lon, elev_cache)
            if rh is not None and rh <= 4 and el < 1400 and (t is None or t < 22):
                rh = None
            rec = {
                "s": "WXM",
                "id": str(did)[:12],
                "n": (d.get("address") or d.get("name") or str(did)[:8]).strip(),
                "la": lat,
                "lo": lon,
                "el": el,
                "_ts": int(obs_ts),
            }
            if t is not None:
                rec["t"] = t
            if rh is not None:
                rec["rh"] = round(rh)
            if td is not None:
                rec["td"] = td
            if pa is not None:
                rec["pa"] = round(pa, 1)
            if w_ms is not None:
                rec["w"] = round(w_ms * 3.6, 1)
            if wg_ms is not None:
                rec["wg"] = round(wg_ms * 3.6, 1)
            if wd is not None:
                rec["wd"] = round(wd)
            if p24 is not None:
                rec["p24"] = round(p24, 1)
            cell_obs.append(rec)

        cache[idx] = {"ts": int(now_ts), "obs": cell_obs}
        fetched += 1
        time.sleep(0.35)

    # Prune stale cache entries (> 75 min) and persist
    active_set = {idx for idx, _ in tr_cells} if tr_cells else set(cache.keys())
    clean_cache = {}
    obs = []
    seen = set()
    for idx, entry in cache.items():
        if idx not in active_set:
            continue
        if now_ts - entry.get("ts", 0) > 4500:
            continue
        clean_cache[idx] = entry
        for rec in entry.get("obs") or []:
            obs_ts = rec.get("_ts", entry.get("ts", 0))
            if abs(now_ts - obs_ts) > 4200:
                continue
            did = rec.get("id")
            if not did or did in seen:
                continue
            seen.add(did)
            out_rec = {k: v for k, v in rec.items() if k != "_ts"}
            obs.append(out_rec)

    try:
        with open(PWS_WXM_CACHE_JSON, "w", encoding="utf-8") as f:
            json.dump(clean_cache, f, ensure_ascii=False, separators=(",", ":"))
    except Exception:
        pass
    print(f"WeatherXM: {len(obs)} canlı istasyon (bu tur {fetched}/{len(tr_cells)} hücre tarandı)")
    return obs


def collect_netatmo(elev_cache):
    """Official Netatmo getpublicdata API (active when NETATMO_ACCESS_TOKEN is set)."""
    token = os.environ.get("NETATMO_ACCESS_TOKEN", "").strip()
    if not token:
        return []
    obs, seen = [], set()
    now_ts = time.time()
    lat_edges = [35.8, 38.0, 40.1, 42.2]
    lon_edges = [25.6, 29.5, 33.4, 37.3, 41.2, 45.0]
    hdrs = {"User-Agent": UA, "Authorization": f"Bearer {token}", "Accept": "application/json"}
    for j in range(len(lat_edges) - 1):
        for i in range(len(lon_edges) - 1):
            url = (
                f"https://api.netatmo.com/api/getpublicdata"
                f"?lat_sw={lat_edges[j]}&lon_sw={lon_edges[i]}"
                f"&lat_ne={lat_edges[j+1]}&lon_ne={lon_edges[i+1]}&filter=true"
            )
            raw = http_get(url, headers=hdrs, timeout=15)
            if not raw:
                continue
            try:
                body = json.loads(raw.decode("utf-8")).get("body") or []
            except Exception:
                continue
            for st in body:
                sid = st.get("_id")
                if not sid or sid in seen:
                    continue
                loc = (st.get("place") or {}).get("location") or []
                if len(loc) < 2:
                    continue
                lon = valid_num(loc[0], 25.5, 45.0, 5)
                lat = valid_num(loc[1], 35.5, 42.5, 5)
                if not _in_turkey_bbox(lat, lon):
                    continue
                el_raw = valid_num((st.get("place") or {}).get("altitude"), -50, 4500)
                el = int(round(el_raw)) if el_raw is not None else lookup_dem_elev(lat, lon, elev_cache)
                t = rh = mslp = w_kmh = wd = p24 = None
                fresh_ok = False
                for mdata in (st.get("measures") or {}).values():
                    if not isinstance(mdata, dict):
                        continue
                    types = mdata.get("type") or []
                    res_map = mdata.get("res") or {}
                    if types and isinstance(res_map, dict):
                        for ts_k, vals in res_map.items():
                            try:
                                if abs(now_ts - int(ts_k)) > 3600:
                                    continue
                            except Exception:
                                continue
                            fresh_ok = True
                            for k_name, v_raw in zip(types, vals or []):
                                if k_name == "temperature":
                                    t = valid_num(v_raw, -50, 60)
                                elif k_name == "humidity":
                                    rh = valid_num(v_raw, 1, 100)
                                elif k_name == "pressure":
                                    mslp = valid_num(v_raw, 950, 1060)
                    if mdata.get("wind_timeutc") and abs(now_ts - mdata["wind_timeutc"]) <= 3600:
                        fresh_ok = True
                        w_kmh = valid_num(mdata.get("wind_strength"), 0, 250)
                        wd = valid_num(mdata.get("wind_angle"), 0, 360)
                    if mdata.get("rain_timeutc") and abs(now_ts - mdata["rain_timeutc"]) <= 3600:
                        fresh_ok = True
                        p24 = valid_num(mdata.get("rain_24h"), 0, 600)
                if not fresh_ok or (t is None and rh is None and mslp is None and w_kmh is None):
                    continue
                seen.add(sid)
                city = (st.get("place") or {}).get("city") or str(sid)[-8:]
                rec = {"s": "NETATMO", "id": str(sid)[-12:], "n": str(city).strip(), "la": lat, "lo": lon, "el": el}
                if t is not None: rec["t"] = t
                if rh is not None: rec["rh"] = round(rh)
                if mslp is not None: rec["p"] = round(mslp, 1)
                if w_kmh is not None: rec["w"] = round(w_kmh, 1)
                if wd is not None: rec["wd"] = round(wd)
                if p24 is not None: rec["p24"] = round(p24, 1)
                obs.append(rec)
    return obs


def collect_davis(elev_cache):
    """Official Davis WeatherLink v2 API (active when DAVIS_API_KEY + DAVIS_API_SECRET are set)."""
    api_key = os.environ.get("DAVIS_API_KEY", "").strip()
    api_secret = os.environ.get("DAVIS_API_SECRET", "").strip()
    if not api_key or not api_secret:
        return []
    hdrs = {"User-Agent": UA, "X-Api-Secret": api_secret, "Accept": "application/json"}
    raw = http_get(f"https://api.weatherlink.com/v2/stations?api-key={urllib.parse.quote(api_key)}", headers=hdrs, timeout=15)
    if not raw:
        return []
    try:
        stations = json.loads(raw.decode("utf-8")).get("stations") or []
    except Exception:
        return []
    obs = []
    now_ts = time.time()
    for st in stations:
        lat = valid_num(st.get("latitude"), 35.5, 42.5, 5)
        lon = valid_num(st.get("longitude"), 25.5, 45.0, 5)
        sid = st.get("station_id")
        if not sid or not _in_turkey_bbox(lat, lon):
            continue
        cur_raw = http_get(f"https://api.weatherlink.com/v2/current/{sid}?api-key={urllib.parse.quote(api_key)}", headers=hdrs, timeout=15)
        if not cur_raw:
            continue
        try:
            sensors = json.loads(cur_raw.decode("utf-8")).get("sensors") or []
        except Exception:
            continue
        t = rh = td = mslp = pa = w_kmh = wd = p24 = None
        fresh_ok = False
        for sen in sensors:
            for row in sen.get("data") or []:
                ts = row.get("ts") or 0
                if ts and abs(now_ts - ts) > 3600:
                    continue
                fresh_ok = True
                if row.get("temp") is not None:
                    t = valid_num((float(row["temp"]) - 32.0) * 5.0 / 9.0, -50, 60)
                if row.get("hum") is not None:
                    rh = valid_num(row["hum"], 1, 100)
                if row.get("dew_point") is not None:
                    td = valid_num((float(row["dew_point"]) - 32.0) * 5.0 / 9.0, -60, 45)
                if row.get("bar_absolute") is not None:
                    pa = valid_num(float(row["bar_absolute"]) * 33.86389, 550, 1065)
                if row.get("bar_sea_level") is not None:
                    mslp = valid_num(float(row["bar_sea_level"]) * 33.86389, 950, 1060)
                if row.get("wind_speed_last") is not None:
                    w_kmh = valid_num(float(row["wind_speed_last"]) * 1.60934, 0, 250)
                if row.get("wind_dir_last") is not None:
                    wd = valid_num(row["wind_dir_last"], 0, 360)
                if row.get("rainfall_last_24_hr_mm") is not None:
                    p24 = valid_num(row["rainfall_last_24_hr_mm"], 0, 600)
        if not fresh_ok or (t is None and rh is None and pa is None and mslp is None and w_kmh is None):
            continue
        el_ft = valid_num(st.get("elevation"), -200, 15000)
        el = int(round(el_ft * 0.3048)) if el_ft is not None else lookup_dem_elev(lat, lon, elev_cache)
        rec = {"s": "DAVIS", "id": str(sid), "n": (st.get("station_name") or f"Davis-{sid}").strip(), "la": lat, "lo": lon, "el": el}
        if t is not None: rec["t"] = t
        if rh is not None: rec["rh"] = round(rh)
        if td is not None: rec["td"] = td
        if pa is not None: rec["pa"] = round(pa, 1)
        if mslp is not None: rec["p"] = round(mslp, 1)
        if w_kmh is not None: rec["w"] = round(w_kmh, 1)
        if wd is not None: rec["wd"] = round(wd)
        if p24 is not None: rec["p24"] = round(p24, 1)
        obs.append(rec)
    return obs


def collect_ecowitt(elev_cache):
    """Official Ecowitt Cloud API v3 (active when ECOWITT_APP_KEY + ECOWITT_API_KEY are set)."""
    app_key = os.environ.get("ECOWITT_APP_KEY", "").strip()
    api_key = os.environ.get("ECOWITT_API_KEY", "").strip()
    if not app_key or not api_key:
        return []
    raw = http_get(
        f"https://api.ecowitt.net/api/v3/device/list?application_key={urllib.parse.quote(app_key)}&api_key={urllib.parse.quote(api_key)}",
        timeout=15,
    )
    devices = []
    if raw:
        try:
            devices = (json.loads(raw.decode("utf-8")).get("data") or {}).get("list") or []
        except Exception:
            devices = []
    obs = []
    for dev in devices:
        mac = dev.get("mac")
        lat = valid_num(dev.get("latitude"), 35.5, 42.5, 5)
        lon = valid_num(dev.get("longitude"), 25.5, 45.0, 5)
        if not mac or not _in_turkey_bbox(lat, lon):
            continue
        rt_raw = http_get(
            f"https://api.ecowitt.net/api/v3/device/real_time?application_key={urllib.parse.quote(app_key)}&api_key={urllib.parse.quote(api_key)}&mac={urllib.parse.quote(mac)}&call_back=all&temp_unitid=1&pressure_unitid=3&wind_speed_unitid=7&rainfall_unitid=12",
            timeout=15,
        )
        if not rt_raw:
            continue
        try:
            data = json.loads(rt_raw.decode("utf-8")).get("data") or {}
        except Exception:
            continue
        outd = data.get("outdoor") or {}
        pres = data.get("pressure") or {}
        wind = data.get("wind") or {}
        rain = data.get("rainfall") or {}
        t = valid_num((outd.get("temperature") or {}).get("value"), -50, 60)
        rh = valid_num((outd.get("humidity") or {}).get("value"), 1, 100)
        td = valid_num((outd.get("dew_point") or {}).get("value"), -60, 45)
        pa = valid_num((pres.get("absolute") or {}).get("value"), 550, 1065)
        mslp = valid_num((pres.get("relative") or {}).get("value"), 950, 1060)
        w_kmh = valid_num((wind.get("wind_speed") or {}).get("value"), 0, 250)
        wg_kmh = valid_num((wind.get("wind_gust") or {}).get("value"), 0, 300)
        wd = valid_num((wind.get("wind_direction") or {}).get("value"), 0, 360)
        p24 = valid_num((rain.get("daily") or {}).get("value"), 0, 600)
        if t is None and rh is None and pa is None and mslp is None and w_kmh is None:
            continue
        el = lookup_dem_elev(lat, lon, elev_cache)
        rec = {"s": "ECOWITT", "id": str(mac)[-12:], "n": (dev.get("name") or f"Ecowitt-{mac[-5:]}").strip(), "la": lat, "lo": lon, "el": el}
        if t is not None: rec["t"] = t
        if rh is not None: rec["rh"] = round(rh)
        if td is not None: rec["td"] = td
        if pa is not None: rec["pa"] = round(pa, 1)
        if mslp is not None: rec["p"] = round(mslp, 1)
        if w_kmh is not None: rec["w"] = round(w_kmh, 1)
        if wg_kmh is not None: rec["wg"] = round(wg_kmh, 1)
        if wd is not None: rec["wd"] = round(wd)
        if p24 is not None: rec["p24"] = round(p24, 1)
        obs.append(rec)
    return obs


def collect_ambient(elev_cache):
    """Official Ambient Weather REST API (active when AMBIENT_API_KEY + AMBIENT_APP_KEY are set)."""
    api_key = os.environ.get("AMBIENT_API_KEY", "").strip()
    app_key = os.environ.get("AMBIENT_APP_KEY", "").strip()
    if not api_key or not app_key:
        return []
    raw = http_get(
        f"https://api.ambientweather.net/v1/devices?applicationKey={urllib.parse.quote(app_key)}&apiKey={urllib.parse.quote(api_key)}",
        timeout=15,
    )
    if not raw:
        return []
    try:
        devs = json.loads(raw.decode("utf-8")) or []
    except Exception:
        return []
    obs = []
    now_ms = time.time() * 1000.0
    for d in devs:
        mac = d.get("macAddress")
        coords = ((d.get("info") or {}).get("coords") or {}).get("coords") or {}
        lat = valid_num(coords.get("lat"), 35.5, 42.5, 5)
        lon = valid_num(coords.get("lon"), 25.5, 45.0, 5)
        ld = d.get("lastData") or {}
        if not mac or not _in_turkey_bbox(lat, lon):
            continue
        if ld.get("dateutc") and abs(now_ms - float(ld["dateutc"])) > 3600000:
            continue
        t = valid_num((float(ld["tempf"]) - 32.0) * 5.0 / 9.0, -50, 60) if ld.get("tempf") is not None else None
        rh = valid_num(ld.get("humidity"), 1, 100)
        td = valid_num((float(ld["dewPoint"]) - 32.0) * 5.0 / 9.0, -60, 45) if ld.get("dewPoint") is not None else None
        pa = valid_num(float(ld["baromabsin"]) * 33.86389, 550, 1065) if ld.get("baromabsin") is not None else None
        mslp = valid_num(float(ld["baromrelin"]) * 33.86389, 950, 1060) if ld.get("baromrelin") is not None else None
        w_kmh = valid_num(float(ld["windspeedmph"]) * 1.60934, 0, 250) if ld.get("windspeedmph") is not None else None
        wg_kmh = valid_num(float(ld["windgustmph"]) * 1.60934, 0, 300) if ld.get("windgustmph") is not None else None
        wd = valid_num(ld.get("winddir"), 0, 360)
        p24 = valid_num(float(ld["dailyrainin"]) * 25.4, 0, 600) if ld.get("dailyrainin") is not None else None
        if t is None and rh is None and pa is None and mslp is None and w_kmh is None:
            continue
        el_m = valid_num(((d.get("info") or {}).get("coords") or {}).get("elevation"), -50, 4500)
        el = int(round(el_m)) if el_m is not None else lookup_dem_elev(lat, lon, elev_cache)
        name = ((d.get("info") or {}).get("name") or f"Ambient-{mac[-5:]}").strip()
        rec = {"s": "AMBIENT", "id": str(mac)[-12:], "n": name, "la": lat, "lo": lon, "el": el}
        if t is not None: rec["t"] = t
        if rh is not None: rec["rh"] = round(rh)
        if td is not None: rec["td"] = td
        if pa is not None: rec["pa"] = round(pa, 1)
        if mslp is not None: rec["p"] = round(mslp, 1)
        if w_kmh is not None: rec["w"] = round(w_kmh, 1)
        if wg_kmh is not None: rec["wg"] = round(wg_kmh, 1)
        if wd is not None: rec["wd"] = round(wd)
        if p24 is not None: rec["p24"] = round(p24, 1)
        obs.append(rec)
    return obs


def collect_sensor_community(elev_cache):
    """Official Sensor.Community (Luftdaten) Open Data API (zero auth): live outdoor meteo sensors in Turkey bbox."""
    raw = http_get("https://data.sensor.community/airrohr/v1/filter/box=35.5,25.5,42.5,45.0", timeout=20)
    if not raw:
        return []
    try:
        items = json.loads(raw.decode("utf-8"))
    except Exception:
        return []
    if not isinstance(items, list):
        return []

    now_ts = time.time()
    latest = {}
    for x in items:
        loc = x.get("location") or {}
        if loc.get("indoor") not in (0, "0", None):
            continue
        sens = x.get("sensor") or {}
        sid = sens.get("id")
        if not sid:
            continue
        lat = valid_num(loc.get("latitude"), 35.5, 42.5, 5)
        lon = valid_num(loc.get("longitude"), 25.5, 45.0, 5)
        if not _in_turkey_bbox(lat, lon):
            continue
        ts_s = x.get("timestamp")
        obs_ts = now_ts
        if ts_s:
            try:
                dt = datetime.datetime.strptime(str(ts_s)[:19], "%Y-%m-%d %H:%M:%S").replace(
                    tzinfo=datetime.timezone.utc
                )
                obs_ts = dt.timestamp()
                if abs(now_ts - obs_ts) > 3600:
                    continue
            except Exception:
                pass
        vals = {}
        for sv in x.get("sensordatavalues") or []:
            vt = sv.get("value_type")
            if vt in ("temperature", "humidity", "pressure", "pressure_at_sealevel"):
                vals[vt] = sv.get("value")
        if not vals:
            continue
        prev = latest.get(sid)
        if prev is None or obs_ts >= prev[0]:
            latest[sid] = (obs_ts, lat, lon, str(loc.get("country") or "TR").upper(), vals)

    obs = []
    for sid, (_ts, lat, lon, cc, vals) in latest.items():
        t = valid_num(vals.get("temperature"), -45, 58)
        rh = valid_num(vals.get("humidity"), 1, 100)
        pa_raw = valid_num(vals.get("pressure"), 55000, 106500)
        pa = round(pa_raw / 100.0, 1) if pa_raw is not None else None
        p_raw = valid_num(vals.get("pressure_at_sealevel"), 95000, 106000)
        mslp = round(p_raw / 100.0, 1) if (pa is None and p_raw is not None) else None
        if t is None and rh is None and pa is None and mslp is None:
            continue
        el = lookup_dem_elev(lat, lon, elev_cache)
        if rh is not None and rh <= 4 and el < 1400 and (t is None or t < 22):
            rh = None
        if t is None and rh is None and pa is None and mslp is None:
            continue
        rec = {
            "s": "SC",
            "id": str(sid),
            "n": f"SC-{cc}-{sid}",
            "la": lat,
            "lo": lon,
            "el": el,
        }
        if t is not None:
            rec["t"] = t
        if rh is not None:
            rec["rh"] = round(rh)
        if pa is not None:
            rec["pa"] = pa
        elif mslp is not None:
            rec["p"] = mslp
        obs.append(rec)
    print(f"Sensor.Community: {len(obs)} canlı açık-hava meteo sensörü")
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


def _calc_td(t, rh):
    r = max(1.0, min(100.0, rh))
    g = math.log(r / 100.0) + (17.625 * t) / (243.04 + t)
    return (243.04 * g) / (17.625 - g)


def update_kalman_station_bias(all_obs, now_sec):
    """
    4-Rejimli (Gündüz/Gece × Sakin-Açık / Rüzgarlı-Bulutlu) İstasyon Bazlı Kalman / MOS Öğrenici.
    - dc: Gündüz Sakin/Açık (güneşli asfalt/yamaç sapması)
    - dw: Gündüz Rüzgarlı/Bulutlu (iyi karışımlı sınır tabaka)
    - nc: Gece Sakin/Açık (ışınımsal vadi soğuk havuzu sapması)
    - nw: Gece Rüzgarlı/Bulutlu (mekanik karışımlı gece tabakası)
    """
    bias_db = {}
    if os.path.exists(BIAS_JSON):
        try:
            with open(BIAS_JSON, "r", encoding="utf-8") as f:
                raw = json.load(f)
            if isinstance(raw, dict):
                bias_db = raw.get("stations", {})
        except Exception:
            bias_db = {}

    # TSİ (UTC+3) gündüz (06..18) vs gece (18..06)
    tsi_hour = ((now_sec // 3600) + 3) % 24
    is_day = 6 <= tsi_hour < 18

    # Canlı ortalama deniz seviyesi sütun sıcaklığı (tek tip aktuelBasinc indirgemesi için)
    t_sl_vals = [o["t"] + 0.0068 * o["el"] for o in all_obs if o.get("t") is not None and o.get("el") is not None]
    t0_col = max(270.0, min(308.0, (sum(t_sl_vals) / len(t_sl_vals) if t_sl_vals else 12.0) + 273.15))

    cell = 0.45
    buckets = {}
    pre = []
    for o in all_obs:
        t = o.get("t")
        el = o.get("el")
        if el is None:
            continue
        dep = None
        if t is not None and o.get("td") is not None:
            dep = max(0.0, t - o["td"])
        elif t is not None and o.get("rh") is not None:
            dep = max(0.0, t - _calc_td(t, o["rh"]))
        pcol = None
        if o.get("pa") is not None and 550 <= o["pa"] <= 1065:
            c = o["pa"] * ((1.0 - (0.0065 * el) / t0_col) ** -5.25588)
            if 955 <= c <= 1055:
                pcol = c
        elif o.get("s") == "METAR" and o.get("p") is not None and 955 <= o["p"] <= 1055:
            pa_m = o["p"] * ((1.0 - (0.0065 * el) / 288.15) ** 5.25588)
            c = pa_m * ((1.0 - (0.0065 * el) / t0_col) ** -5.25588)
            if 955 <= c <= 1055:
                pcol = c
        elif o.get("p") is not None and 955 <= o["p"] <= 1055:
            pcol = o["p"]
        w_val = o.get("w")
        wlog = math.log1p(max(0.0, w_val)) if w_val is not None else None
        if t is None and dep is None and pcol is None and wlog is None:
            continue

        # Atmosferik rejim sınıflandırması: sakin-açık (c) vs rüzgarlı/bulutlu/yağışlı (w)
        wx = str(o.get("wx") or "").upper()
        cld = o.get("cld")
        has_rain = (o.get("p10") or 0) > 0 or (o.get("p1") or 0) > 0.2
        is_cloudy_wx = any(tk in wx for tk in ("CB", "Y", "KY", "SY", "RA", "SN", "TS", "DZ", "SH"))
        is_windy = (w_val is not None and w_val >= 11.5)
        is_overcast = (cld is not None and cld >= 62) or is_cloudy_wx or has_rain
        reg = ("dw" if (is_windy or is_overcast) else "dc") if is_day else ("nw" if (is_windy or is_overcast) else "nc")

        src_tag = o.get("s", "")
        is_wmo = src_tag in ("MGM", "METAR")
        key = f"{src_tag}:{o.get('id') or o.get('n', '')}"
        item = {
            "o": o, "k": key, "reg": reg, "wmo": is_wmo, "la": o["la"], "lo": o["lo"], "el": el,
            "t": t, "dep": dep, "pcol": pcol, "wlog": wlog
        }
        pre.append(item)
        bk = (int(math.floor(o["lo"] / cell)), int(math.floor(o["la"] / cell)))
        buckets.setdefault(bk, []).append(item)

    alpha = 0.018
    updated_count = 0

    for a in pre:
        bx = int(math.floor(a["lo"] / cell))
        by = int(math.floor(a["la"] / cell))
        nb_wmo, nb_all = [], []
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                for b in buckets.get((bx + dx, by + dy), ()):
                    if b is a:
                        continue
                    dla = b["la"] - a["la"]
                    dlo = (b["lo"] - a["lo"]) * 0.76
                    d2 = dla * dla + dlo * dlo
                    if d2 <= 0.40 * 0.40:
                        nb_all.append((d2, b))
                        if b["wmo"]:
                            nb_wmo.append((d2, b))
        # Calibrate every station (especially PWS networks!) against WMO-grade MGM/METAR neighbors when >= 3 exist!
        nb = nb_wmo if len(nb_wmo) >= 3 else nb_all
        if len(nb) < 3:
            continue
        nb.sort(key=lambda x: x[0])

        st = bias_db.get(a["k"])
        if not isinstance(st, dict):
            st = {"bp": 0.0, "bw": 0.0, "n": 0}
        reg = a["reg"]
        k_t = f"bt_{reg}"
        k_d = f"bd_{reg}"
        k_n = f"n_{reg}"

        # 1. Rejim-koşullu sıcaklık artığı (7-NN yerel medyan)
        if a["t"] is not None:
            tv = [b["t"] + 0.0068 * (b["el"] - a["el"]) for _, b in nb[:12] if b["t"] is not None][:9]
            if len(tv) >= 3:
                tv.sort()
                rt = max(-4.0, min(4.0, a["t"] - tv[len(tv) // 2]))
                st[k_t] = round(max(-3.0, min(3.0, (1.0 - alpha) * st.get(k_t, 0.0) + alpha * rt)), 3)

        # 2. Rejim-koşullu çiğ noktası depresyonu artığı
        if a["dep"] is not None:
            dv = [b["dep"] + 0.0020 * (b["el"] - a["el"]) for _, b in nb[:14] if b["dep"] is not None][:7]
            if len(dv) >= 3:
                dv.sort()
                rd = max(-5.0, min(5.0, a["dep"] - dv[len(dv) // 2]))
                st[k_d] = round(max(-4.0, min(4.0, (1.0 - alpha) * st.get(k_d, 0.0) + alpha * rd)), 3)

        # 3. Basınç kalibrasyon artığı (rejimden bağımsız kalıcı barometre ofseti)
        if a["pcol"] is not None:
            pv = [b["pcol"] for _, b in nb[:16] if b["pcol"] is not None][:7]
            if len(pv) >= 3:
                pv.sort()
                rp = max(-4.5, min(4.5, a["pcol"] - pv[len(pv) // 2]))
                st["bp"] = round(max(-3.5, min(3.5, (1.0 - alpha) * st.get("bp", 0.0) + alpha * rp)), 3)

        # 4. Rüzgar maruziyet / siperlenme artığı (log1p uzayında)
        if a["wlog"] is not None:
            wv = [b["wlog"] for _, b in nb[:16] if b["wlog"] is not None][:7]
            if len(wv) >= 3:
                wv.sort()
                rw = max(-1.2, min(1.2, a["wlog"] - wv[len(wv) // 2]))
                st["bw"] = round(max(-0.85, min(0.85, (1.0 - alpha) * st.get("bw", 0.0) + alpha * rw)), 3)

        st["n"] = min(5000, int(st.get("n", 0)) + 1)
        st[k_n] = min(5000, int(st.get(k_n, 0)) + 1)
        bias_db[a["k"]] = st
        updated_count += 1

        # Rejim güven ağırlıklı düzeltme (en az 6 örnek birikmeden devreye girmez)
        n_reg = st[k_n]
        if n_reg >= 6:
            conf_reg = min(1.0, n_reg / 36.0) * 0.75
            bt = round(st.get(k_t, 0.0) * conf_reg, 2)
            bd = round(st.get(k_d, 0.0) * conf_reg, 2)
            if abs(bt) >= 0.05:
                a["o"]["bt"] = bt
            if abs(bd) >= 0.05:
                a["o"]["bd"] = bd
        if st["n"] >= 6:
            conf_all = min(1.0, st["n"] / 48.0) * 0.75
            bp = round(st.get("bp", 0.0) * conf_all, 2)
            bw = round(st.get("bw", 0.0) * conf_all, 2)
            if abs(bp) >= 0.05:
                a["o"]["bp"] = bp
            if abs(bw) >= 0.03:
                a["o"]["bw"] = bw

    try:
        with open(BIAS_JSON, "w", encoding="utf-8") as f:
            json.dump({"updatedEpochSec": now_sec, "regimes": ["dc", "dw", "nc", "nw"], "stations": bias_db}, f, ensure_ascii=False, separators=(",", ":"))
    except Exception as e:
        print(f"Kalman bias kayit uyarisi: {e}")
    return updated_count


def pack_data(*args):
    """
    scripts/pack-data.js ile tarayıcı dosyalarını üretir (js/codec.js: sıkıştırma, js/engine.js: analiz).
    Betik yazmadan önce sonucu kaynağıyla karşılaştırır; hata olursa eldeki dosya değişmez.
    """
    try:
        res = subprocess.run(["node", PACKER, *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
    except Exception as exc:
        print(f"Paketleme calismadi ({args[0]}): {exc}")
        return False
    print((res.stdout if res.returncode == 0 else f"Paketleme hatasi ({args[0]}): {res.stderr}").strip())
    return res.returncode == 0


def ukmo_bin_run():
    """Eldeki data/ukmo.bin hangi koşudan? → (koşu başlangıcı, yayına giriş zamanı)"""
    try:
        with open(UKMO_BIN, "rb") as f:
            magic, _rows, _cols, _hours, _t0, run_init, run_avail, _updated = struct.unpack("<IBBHIIII", f.read(24))
        return (run_init, run_avail) if magic == 0x314D4B55 else (0, 0)
    except Exception:
        return (0, 0)


def sync_ukmo_grid():
    """
    Open-Meteo UKMO 10 km deterministik modelinin en son koşusunu (00Z/06Z/12Z/18Z) meta.json üzerinden
    izler; yeni koşu çıktığında 9x11 (99 nokta) ızgarayı bir kez indirir ve kayıpsız sıkıştırıp
    data/ukmo.bin olarak yazar. Ziyaretçiler yalnızca bu dosyayı indirir, Open-Meteo sınırına takılmaz.
    """
    meta_url = "https://api.open-meteo.com/data/ukmo_global_deterministic_10km/static/meta.json"
    raw_meta = http_get(meta_url, timeout=15)
    if not raw_meta:
        return "meta-skip"
    try:
        meta = json.loads(raw_meta.decode("utf-8"))
    except Exception:
        return "meta-parse-err"

    run_avail = int(meta.get("last_run_availability_time") or 0)
    run_init = int(meta.get("last_run_initialisation_time") or 0)
    cur_init, cur_avail = ukmo_bin_run()
    if run_init > 0 and cur_init == run_init and run_avail - cur_avail < 1800:
        return f"up-to-date(init={run_init})"

    rows, cols = 9, 11
    lat_min, lat_max = 39.55, 41.25
    lon_min, lon_max = 28.05, 30.40
    lats, lons = [], []
    for j in range(rows):
        la = lat_max - (j / (rows - 1)) * (lat_max - lat_min)
        for i in range(cols):
            lo = lon_min + (i / (cols - 1)) * (lon_max - lon_min)
            lats.append(f"{la:.3f}")
            lons.append(f"{lo:.3f}")

    # Haritanın kullandığı değişkenler; js/codec.js içindeki UKMO_VARS ile aynı olmalı
    vars_str = ",".join([
        "pressure_msl", "temperature_2m", "relative_humidity_2m", "dew_point_2m",
        "temperature_925hPa", "geopotential_height_925hPa", "temperature_850hPa", "geopotential_height_850hPa",
        "temperature_700hPa", "geopotential_height_700hPa", "temperature_500hPa",
        "relative_humidity_925hPa", "relative_humidity_850hPa", "relative_humidity_700hPa",
        "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high", "cloud_cover", "visibility",
        "wind_speed_10m", "wind_gusts_10m", "wind_direction_10m", "wind_speed_500hPa", "wind_direction_500hPa",
        "precipitation", "snowfall", "cape"
    ])

    # Yarım kalan indirme sonraki turda kaldığı yerden sürer (429/zaman aşımında baştan başlamaz)
    all_pts = []
    chunk_size = cols
    partial_key = [vars_str, run_init, run_avail]
    try:
        with open(UKMO_PARTIAL, "r", encoding="utf-8") as f:
            saved = json.load(f)
        if saved.get("key") == partial_key:
            all_pts = saved["points"]
    except Exception:
        pass
    for c0 in range(len(all_pts), len(lats), chunk_size):
        la_s = ",".join(lats[c0:c0 + chunk_size])
        lo_s = ",".join(lons[c0:c0 + chunk_size])
        url = (
            f"https://api.open-meteo.com/v1/forecast?latitude={la_s}&longitude={lo_s}"
            f"&hourly={vars_str}&models=ukmo_global_deterministic_10km"
            f"&forecast_days=8&timezone=UTC&timeformat=unixtime"
        )
        raw_chunk = None
        last_err = ""
        for attempt in range(2):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=25) as resp:
                    raw_chunk = resp.read()
                break
            except Exception as exc:
                last_err = str(exc)
                if attempt == 0:
                    time.sleep(2.5)
        if not raw_chunk:
            print(f"UKMO chunk={c0} hata: {last_err}")
            return f"fetch-failed(chunk={c0})"
        try:
            parsed = json.loads(raw_chunk.decode("utf-8"))
        except Exception:
            return "json-failed"
        arr = parsed if isinstance(parsed, list) else [parsed]
        if len(arr) != chunk_size:
            return f"chunk-incomplete({len(arr)})"
        all_pts.extend(arr)
        with open(UKMO_PARTIAL, "w", encoding="utf-8") as f:
            json.dump({"key": partial_key, "points": all_pts}, f)
        if c0 + chunk_size < len(lats):
            time.sleep(2.2)

    if len(all_pts) != rows * cols:
        return f"incomplete({len(all_pts)})"

    # Koşunun ulaşmadığı son saatler atılır (UKMO ufku 169 saat); değerler yuvarlanmadan paketlenir
    t0 = all_pts[0].get("hourly", {}).get("temperature_2m", [])
    valid_h = 0
    for h_i, v in enumerate(t0):
        if v is not None:
            valid_h = h_i + 1
    max_h = max(24, min(169, valid_h))
    model = {
        "rows": rows,
        "cols": cols,
        "runInitSec": run_init,
        "runAvailSec": run_avail,
        "updatedEpochSec": int(time.time()),
        "time": all_pts[0]["hourly"]["time"][:max_h],
        "points": [
            {"elevation": p.get("elevation"), "hourly": {k: v[:max_h] for k, v in p["hourly"].items() if k != "time"}}
            for p in all_pts
        ],
    }
    full = UKMO_PARTIAL + ".tmp"
    with open(full, "w", encoding="utf-8") as f:
        json.dump(model, f, separators=(",", ":"))
    packed = pack_data("ukmo", full)
    os.remove(full)
    if not packed:
        return "pack-failed"  # indirilen noktalar durur, sonraki turda yalnızca paketleme yinelenir
    os.remove(UKMO_PARTIAL)
    return f"updated(pts={len(all_pts)},h={max_h},init={run_init})"


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    meta = load_mgm_meta()
    elev_cache = load_pws_elev_cache()
    elev_before = len(elev_cache)

    mgm_obs = collect_mgm(meta)
    metar_obs = collect_metar()
    wxm_obs = collect_weatherxm(elev_cache)
    sc_obs = collect_sensor_community(elev_cache)
    netatmo_obs = collect_netatmo(elev_cache)
    davis_obs = collect_davis(elev_cache)
    ecowitt_obs = collect_ecowitt(elev_cache)
    ambient_obs = collect_ambient(elev_cache)
    radars = collect_regional_radars()

    if len(elev_cache) != elev_before:
        save_pws_elev_cache(elev_cache)

    all_obs = mgm_obs + metar_obs + wxm_obs + sc_obs + netatmo_obs + davis_obs + ecowitt_obs + ambient_obs
    now_sec = int(time.time())
    bias_n = update_kalman_station_bias(all_obs, now_sec) if all_obs else 0
    counts = {
        "mgm": len(mgm_obs),
        "metar": len(metar_obs),
        "wxm": len(wxm_obs),
        "sc": len(sc_obs),
        "netatmo": len(netatmo_obs),
        "davis": len(davis_obs),
        "ecowitt": len(ecowitt_obs),
        "ambient": len(ambient_obs),
    }
    payload = {
        "updatedEpochSec": now_sec,
        "counts": counts,
        "radars": radars,
        "obs": all_obs,
    }
    if all_obs:
        with open(OUT_JSON, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        # Hazır analiz üretilemezse eskisi de kalkar: site ham gözlemlerden (now.json) kendisi hesaplar
        if not pack_data("now") and os.path.exists(NOW_BIN):
            os.remove(NOW_BIN)
    else:
        print("Uyari: Hic gozlem alinamadi, mevcut dosya korundu.")
    ukmo_status = sync_ukmo_grid()
    if all_obs:
        print(
            f"METFS NOW guncellendi: MGM={len(mgm_obs)}, METAR={len(metar_obs)}, "
            f"WXM={len(wxm_obs)}, SC={len(sc_obs)}, Netatmo={len(netatmo_obs)}, Davis={len(davis_obs)}, "
            f"Ecowitt={len(ecowitt_obs)}, Ambient={len(ambient_obs)}, "
            f"KalmanBias={bias_n}, UKMO={ukmo_status}, MAX Radarlar={radars}"
        )


if __name__ == "__main__":
    main()
